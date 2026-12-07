import { extractSessionToken, resolveUserFromSession } from '../_supabase.js';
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

function serializeCookieClicks(clicks) {
  const compact = clicks.slice(-10).map((c) => ({
    tgt: String(c.target || 'BUTTON').slice(0, 12),
    a: c.atOrigin ? 1 : 0,
    kr: c.keyRecent ? 1 : 0,
    m: Number(c.movesBeforeClick) || 0,
    ad: Number(c.approachDistPx) || 0,
    j: Number(c.jumpDistPx) || 0,
    ic: Number(c.interClickMs) || 0,
    d: Number.isFinite(Number(c.downToClickMs)) ? Number(c.downToClickMs) : -1,
    k: Number(c.keysSinceLastClick) || 0,
  }));
  return encodeURIComponent(JSON.stringify(compact));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  let body = req.body || {};
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const sessionToken = extractSessionToken(req);
  const user = sessionToken ? await resolveUserFromSession(sessionToken) : null;
  const sessionKey = sessionToken || req.headers['x-forwarded-for'] || 'anon';
  const cache = getTelemetryState(sessionKey);

  // Merge rolling cookie clicks if warm memory has fewer records
  const cookieClicks = readCookieClicks(req);
  if (cache.click_history.length === 0 && cookieClicks.length > 0) {
    cache.click_history.push(...cookieClicks);
  }

  const keystrokesIn = Array.isArray(body.keystrokes) ? body.keystrokes : [];
  const mouseIn = Array.isArray(body.mouse) ? body.mouse : [];
  const clicksIn = Array.isArray(body.clicks) ? [...body.clicks] : [];
  const scrollsIn = Array.isArray(body.scrolls) ? body.scrolls : [];

  const separatedMoves = [];
  for (const m of mouseIn) {
    if (m && typeof m === 'object' && m.type === 'click') {
      clicksIn.push(m);
    } else {
      separatedMoves.push(m);
    }
  }

  cache.keystrokes += keystrokesIn.length;
  for (const k of keystrokesIn) {
    if (k && typeof k === 'object' && k.flightTime !== undefined) {
      const ft = Number(k.flightTime);
      if (Number.isFinite(ft) && ft >= 0 && ft < 10000) {
        cache.flight_times.push(ft);
      }
    }
  }
  cache.flight_times = cache.flight_times.slice(-100);

  cache.mouse_events += separatedMoves.length;
  cache.clicks += clicksIn.length;
  for (const c of clicksIn) {
    if (c && typeof c === 'object') {
      cache.click_history.push(c);
    }
  }
  cache.click_history = cache.click_history.slice(-24);
  cache.scrolls += scrollsIn.length;

  const isSecure = process.env.NODE_ENV === 'production';
  const secureFlag = isSecure ? '; Secure' : '';

  // Check if signed-in user is already banned
  const userBan = user ? await getUserBanRecord(user.username) : null;
  if (user && (user.isBanned || userBan)) {
    const memBan = userBan;
    res.setHeader('Set-Cookie', [
      `railsim_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`,
      `__rs_tel_win=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`,
    ]);
    return res.status(200).json({
      status: 'banned',
      banned: true,
      detectionEnabled: true,
      riskScore: user.detectionScore || memBan?.detectionScore || 95,
      securityAction: 'BANNED (Automated Bot Detected)',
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
    });
  }

  const setting = await getDetectionSetting();
  if (!setting.enabled) {
    res.setHeader(
      'Set-Cookie',
      `__rs_tel_win=${serializeCookieClicks(cache.click_history)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1800${secureFlag}`
    );
    return res.status(200).json({
      status: 'received',
      banned: false,
      detectionEnabled: false,
      riskScore: 14,
      securityAction: 'ALLOW (Detection Disabled)',
    });
  }

  const evalRes = evaluateSessionBehavior(cache);
  const enforce = body.enforce !== false;

  if (enforce && evalRes.is_bot && user && user.role !== 'admin') {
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
    res.setHeader('Set-Cookie', [
      `railsim_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`,
      `__rs_tel_win=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`,
    ]);
    return res.status(200).json({
      status: 'banned',
      banned: true,
      detectionEnabled: true,
      riskScore: evalRes.risk_score,
      securityAction: 'BANNED (Automated Bot Detected)',
      banInfo: {
        username: user.username,
        fullName: user.fullName,
        reason: evalRes.reason,
        bannedAt: bannedObj?.banned_at || new Date().toISOString(),
        score: evalRes.risk_score,
        signals: evalRes.explainability,
        stats: evalRes.stats,
      },
    });
  }

  res.setHeader(
    'Set-Cookie',
    `__rs_tel_win=${serializeCookieClicks(cache.click_history)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1800${secureFlag}`
  );
  return res.status(200).json({
    status: 'received',
    banned: false,
    detectionEnabled: true,
    riskScore: evalRes.risk_score,
    securityAction: evalRes.security_action,
    explainability: evalRes.explainability,
  });
}
