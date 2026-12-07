import { extractSessionToken, resolveUserFromSession, getSupabaseClient } from './_supabase.js';
import {
  getAdminUsersAndDetection,
  setDetectionEnabled,
  unbanUserAccount,
  banUserAccount,
} from './_detector.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Cache-Control');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const sessionToken = extractSessionToken(req);
  if (!sessionToken) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Administrative authentication required.' });
  }

  const adminUser = await resolveUserFromSession(sessionToken);
  if (!adminUser) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Administrative authentication required.' });
  }
  if (adminUser.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden', message: 'Administrative privileges required.' });
  }

  let body = req.body || {};
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const route = String(req.query?.route || '').toLowerCase();

  try {
    if (route === 'dashboard') {
      const { setting, users, bannedUsers } = await getAdminUsersAndDetection();
      return res.status(200).json({
        totalUsers: users.length,
        bannedUsersCount: bannedUsers.length,
        detectionEnabled: setting.enabled,
        totalBookings: 0,
        activeSessionsCount: 0,
        avgRisk: 14,
        recentBookings: [],
      });
    }

    if (route === 'users') {
      const { users } = await getAdminUsersAndDetection();
      return res.status(200).json(users);
    }

    if (route === 'detection-status') {
      const { setting, users, bannedUsers, logs } = await getAdminUsersAndDetection();
      return res.status(200).json({
        enabled: setting.enabled,
        updatedAt: setting.updated_at,
        updatedBy: setting.updated_by,
        bannedCount: bannedUsers.length,
        bannedUsers,
        users,
        logs,
      });
    }

    if (route === 'detection-toggle') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      if (typeof body.enabled === 'undefined') {
        return res.status(400).json({ success: false, error: 'Missing enabled boolean flag' });
      }
      const setting = await setDetectionEnabled(Boolean(body.enabled), adminUser.username || 'admin');
      return res.status(200).json({
        success: true,
        enabled: setting.enabled,
        updatedAt: setting.updated_at,
        updatedBy: setting.updated_by,
        message: `Detection system ${setting.enabled ? 'ENABLED' : 'DISABLED'}.`,
      });
    }

    if (route === 'detection-banned') {
      const { bannedUsers, logs } = await getAdminUsersAndDetection();
      return res.status(200).json({ bannedUsers, logs });
    }

    if (route === 'unban') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      const userId = Number(req.query?.id);
      const usernameHint = String(body.username || req.query?.username || '').trim();
      const updated = await unbanUserAccount(userId, adminUser.username || 'admin', usernameHint);
      if (!updated) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }
      return res.status(200).json({
        success: true,
        message: `User '${updated.username}' has been unbanned and granted direct access.`,
        user: updated,
      });
    }

    if (route === 'ban') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      const userId = Number(req.query?.id);
      const reason = String(body.reason || 'Manually banned by administrator').trim();
      const supabase = getSupabaseClient();
      let target = null;
      if (supabase) {
        try {
          const { data } = await supabase.from('users').select('*').eq('id', userId).maybeSingle();
          target = data;
        } catch {}
      }
      if (!target) {
        const { users } = await getAdminUsersAndDetection();
        target = users.find((u) => Number(u.id) === userId);
      }
      if (!target) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }
      if ((target.role || 'user') === 'admin') {
        return res.status(400).json({ success: false, error: 'Administrator accounts cannot be banned.' });
      }
      const updated = await banUserAccount({
        userId: target.id,
        username: target.username,
        fullName: target.full_name || target.fullName || target.username,
        email: target.email,
        role: target.role || 'user',
        reason,
        riskScore: 100,
        bannedBy: `Admin (${adminUser.username || 'admin'})`,
      });
      return res.status(200).json({
        success: true,
        message: `User '${target.username}' has been banned.`,
        user: updated,
      });
    }

    if (route === 'bookings') {
      const supabase = getSupabaseClient();
      let dbBookings = [];
      if (supabase) {
        try {
          const { data, error } = await supabase
            .from('bookings')
            .select('*, users(username, full_name, email), passengers(*)')
            .order('created_at', { ascending: false })
            .limit(100);
          if (!error && Array.isArray(data)) {
            dbBookings = data.map((b) => ({
              ...b,
              username: b.users?.username || 'traveler',
              full_name: b.users?.full_name || b.users?.username || 'Traveler',
              user_email: b.users?.email || b.contact_email || '',
              passengers: Array.isArray(b.passengers) ? b.passengers : [],
              passenger_count: Array.isArray(b.passengers) ? b.passengers.length : 1,
            }));
          }
        } catch (err) {
          console.warn('[Admin Bookings Fetch Warning]', err?.message || err);
        }
      }
      const seenPnrs = new Set(dbBookings.map((b) => b.pnr));
      const memBookings = (globalThis.__rs_bookings || []).filter((b) => !seenPnrs.has(b.pnr));
      return res.status(200).json([...dbBookings, ...memBookings]);
    }

    if (route === 'security-sessions') {
      const supabase = getSupabaseClient();
      if (supabase) {
        try {
          const { data } = await supabase
            .from('active_sessions')
            .select('*')
            .not('session_token', 'like', '__rs_%')
            .order('last_active', { ascending: false })
            .limit(50);
          return res.status(200).json(data || []);
        } catch {}
      }
      return res.status(200).json([]);
    }

    return res.status(404).json({ error: `Admin route '${route}' not found` });
  } catch (err) {
    console.error('[Admin API Error]', err);
    return res.status(500).json({ error: err?.message || 'Internal admin server error' });
  }
}
