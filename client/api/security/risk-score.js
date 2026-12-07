import { extractSessionToken, resolveUserFromSession, clearSessionCookie } from '../_supabase.js';
import {
  evaluateSessionBehavior,
  getDetectionSetting,
  banUserAccount,
  getUserBanRecord,
  getTelemetryState,
} from '../_detector.js';

function readCookieClicks(req) {
  try {
    const cookieHeader = req.headers.cookie || '';
    const match = cookieHeader.match(/__rs_tel_win=([^;]+)/);
    if (!match) return [];
    const parsed = JSON.parse(decodeURIComponent(match[1]));
    if (!Array.isArray(parsed)) return [];
    return parsed.map((c) => ({
      type: 'click',
      target: c.tgt || 'BUTTON',
      atOrigin: Boolean(c.a),
      keyRecent: Boolean(c.kr),
      movesBeforeClick: Number(c.m) || 0,
      approachDistPx: Number(c.ad) || 0,
      jumpDistPx: Number(c.j) || 0,
      interClickMs: Number(c.ic) || 0,
      downToClickMs: Number.isFinite(Number(c.d)) ? Number(c.d) : -1,
      keysSinceLastClick: Number(c.k) || 0,
    }));
  } catch {
    return [];
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Cache-Control');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const sessionToken = extractSessionToken(req);
  const user = sessionToken ? await resolveUserFromSession(sessionToken) : null;
  const sessionKey = sessionToken || req.headers['x-forwarded-for'] || 'anon';
  const cache = getTelemetryState(sessionKey);

  const cookieClicks = readCookieClicks(req);
  if (cache.click_history.length === 0 && cookieClicks.length > 0) {
    cache.click_history.push(...cookieClicks);
  }

  const userBan = user ? await getUserBanRecord(user.username) : null;
  if (user && (user.isBanned || userBan)) {
    const memBan = userBan;
    clearSessionCookie(res);
    return res.status(200).json({
      sessionToken: sessionToken || 'banned-session',
      riskScore: user.detectionScore || memBan?.detectionScore || 95,
      securityAction: 'BANNED (Automated Bot Detected)',
      detectionEnabled: true,
      banned: true,
      banInfo: {
        username: user.username,
        fullName: user.fullName,
        reason:
          user.bannedReason ||
          memBan?.bannedReason ||
          'Automated mouse-clicking / script behavior detected.',
        bannedAt: user.bannedAt || memBan?.bannedAt || null,
        score: user.detectionScore || memBan?.detectionScore || 95,
      },
      telemetryStats: {
        keystrokes: cache.keystrokes,
        mouse_events: cache.mouse_events,
        clicks: cache.clicks,
        scrolls: cache.scrolls,
      },
      explainability: [],
    });
  }

  const setting = await getDetectionSetting();
  if (!setting.enabled) {
    return res.status(200).json({
      sessionToken: sessionToken || 'prod-session',
      riskScore: 14,
      securityAction: 'ALLOW (Detection Disabled)',
      detectionEnabled: false,
      banned: false,
      telemetryStats: {
        keystrokes: cache.keystrokes,
        mouse_events: cache.mouse_events,
        clicks: cache.clicks,
        scrolls: cache.scrolls,
      },
      explainability: [
        {
          feature: 'Detection System Status',
          weight: 1.0,
          verdict: 'Disabled by Administrator — direct access active',
        },
      ],
    });
  }

  const evalRes = evaluateSessionBehavior(cache);
  if (evalRes.is_bot && user && user.role !== 'admin') {
    const bannedObj = await banUserAccount({
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      reason: evalRes.reason,
      riskScore: evalRes.risk_score,
      bannedBy: 'Mouse-Click Detection System',
      sessionToken,
      evidence: evalRes.stats,
    });
    clearSessionCookie(res);
    return res.status(200).json({
      sessionToken: sessionToken || 'banned-session',
      riskScore: evalRes.risk_score,
      securityAction: 'BANNED (Automated Bot Detected)',
      detectionEnabled: true,
      banned: true,
      banInfo: {
        username: user.username,
        fullName: user.fullName,
        reason: evalRes.reason,
        bannedAt: bannedObj?.banned_at || new Date().toISOString(),
        score: evalRes.risk_score,
        signals: evalRes.explainability,
      },
      telemetryStats: evalRes.stats,
      explainability: evalRes.explainability,
    });
  }

  return res.status(200).json({
    sessionToken: sessionToken || 'prod-session',
    riskScore: evalRes.risk_score,
    securityAction: evalRes.security_action,
    detectionEnabled: true,
    banned: false,
    telemetryStats: {
      keystrokes: cache.keystrokes,
      mouse_events: cache.mouse_events,
      clicks: cache.clicks,
      scrolls: cache.scrolls,
    },
    explainability: evalRes.explainability,
  });
}
