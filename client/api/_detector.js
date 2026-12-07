import { getSupabaseClient } from './_supabase.js';

const g = globalThis;
if (!g.__rs_detection_state) {
  g.__rs_detection_state = {
    enabled: true,
    updatedAt: null,
    updatedBy: 'system',
    bannedByUsername: new Map(),
    logs: [],
    telemetryCache: new Map(),
  };
}

const mem = g.__rs_detection_state;

function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function stddev(values) {
  if (!values || values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function evaluateSessionBehavior(sessionState = {}) {
  const clicks = Array.isArray(sessionState.click_history) ? sessionState.click_history : [];
  const flightTimes = Array.isArray(sessionState.flight_times) ? sessionState.flight_times : [];
  const totalKeystrokes = safeNum(sessionState.keystrokes, 0);
  const totalMouseMoves = safeNum(sessionState.mouse_events, 0);
  const totalClicks = safeNum(sessionState.clicks, clicks.length);
  const totalScrolls = safeNum(sessionState.scrolls, 0);

  const recentClicks = clicks.slice(-12);
  let pointerClicks = recentClicks.filter(
    (c) => !(Boolean(c.atOrigin) && Boolean(c.keyRecent) && String(c.target || '').toUpperCase() === 'BUTTON')
  );

  for (const windowLen of [4, 3]) {
    if (pointerClicks.length >= windowLen) {
      const trailingWindow = pointerClicks.slice(-windowLen);
      const hits = trailingWindow.filter(
        (c) =>
          safeNum(c.movesBeforeClick, 0) <= 1 &&
          safeNum(c.downToClickMs, -1) >= 0 &&
          safeNum(c.downToClickMs, -1) <= 4 &&
          (Boolean(c.atOrigin) || safeNum(c.jumpDistPx, 0) >= 40)
      ).length;
      if (hits === windowLen && pointerClicks.length > windowLen) {
        pointerClicks = trailingWindow;
        break;
      }
    }
  }

  if (pointerClicks.length < 3) {
    return {
      risk_score: 14,
      is_bot: false,
      reason: '',
      security_action: 'ALLOW (Collecting Baseline Telemetry)',
      explainability: [
        {
          feature: 'Mouse Clicking & Approach Kinematics',
          weight: 0.45,
          verdict: `Monitoring (${pointerClicks.length} pointer interactions recorded)`,
        },
        {
          feature: 'Typing Flight Time Variance',
          weight: 0.30,
          verdict: 'Normal human distribution',
        },
        {
          feature: 'Scroll & Navigation Cadence',
          weight: 0.25,
          verdict: 'Baseline observation active',
        },
      ],
      stats: {
        total_clicks: totalClicks,
        recent_pointer_clicks: pointerClicks.length,
        mouse_events: totalMouseMoves,
        keystrokes: totalKeystrokes,
        scrolls: totalScrolls,
      },
    };
  }

  const n = pointerClicks.length;
  let zeroApproachClicks = 0;
  let teleportClicks = 0;
  let originClicks = 0;
  let instantPressClicks = 0;
  const interClickIntervals = [];
  const approachDistances = [];

  pointerClicks.forEach((c, idx) => {
    const movesBefore = safeNum(c.movesBeforeClick, 0);
    const approachDist = safeNum(c.approachDistPx, 0);
    const jumpDist = safeNum(c.jumpDistPx, 0);
    const downToClick = safeNum(c.downToClickMs, -1);
    const interClick = safeNum(c.interClickMs, 0);
    const atOrigin = Boolean(c.atOrigin);

    approachDistances.push(approachDist);
    if (idx > 0 && interClick > 0 && interClick < 15000) {
      interClickIntervals.push(interClick);
    }
    if (atOrigin) originClicks += 1;
    if (movesBefore === 0 && (atOrigin || jumpDist >= 40)) zeroApproachClicks += 1;
    if (movesBefore <= 1 && jumpDist >= 60) teleportClicks += 1;
    if (downToClick >= 0 && downToClick <= 4) instantPressClicks += 1;
  });

  const zeroApproachRatio = zeroApproachClicks / n;
  const originRatio = originClicks / n;
  const instantRatio = instantPressClicks / n;
  const teleportRatio = teleportClicks / n;
  const meanApproach = approachDistances.reduce((a, b) => a + b, 0) / n;
  const meanInterClick =
    interClickIntervals.length > 0
      ? interClickIntervals.reduce((a, b) => a + b, 0) / interClickIntervals.length
      : 2000;
  const stdInterClick = stddev(interClickIntervals);

  const keystrokesInWindow = pointerClicks.reduce(
    (sum, c) => sum + safeNum(c.keysSinceLastClick, 0),
    0
  );
  const recentFlights = flightTimes.slice(-25);
  const flightStd = recentFlights.length >= 8 ? stddev(recentFlights) : null;

  let score = 12;
  let activeSignals = 0;
  const reasons = [];
  const explainability = [];

  if (
    (zeroApproachRatio >= 0.7 && zeroApproachClicks >= 3) ||
    (teleportRatio >= 0.65 && teleportClicks >= 3)
  ) {
    score += 38;
    activeSignals += 1;
    reasons.push(
      `${Math.max(zeroApproachClicks, teleportClicks)}/${n} clicks had no cursor approach trajectory`
    );
    explainability.push({
      feature: 'Cursor Approach & Click Kinematics',
      weight: 0.40,
      verdict: `Anomalous teleportation (${zeroApproachClicks}/${n} clicks without mouse trajectory)`,
    });
  } else if (zeroApproachRatio >= 0.45 && zeroApproachClicks >= 2) {
    score += 18;
    explainability.push({
      feature: 'Cursor Approach & Click Kinematics',
      weight: 0.40,
      verdict: `Elevated low-approach clicks (${zeroApproachClicks}/${n})`,
    });
  } else {
    explainability.push({
      feature: 'Cursor Approach & Click Kinematics',
      weight: 0.40,
      verdict: `Natural cursor trajectory (avg ${meanApproach.toFixed(0)}px approach)`,
    });
  }

  if (originRatio >= 0.6 && originClicks >= 3) {
    score += 28;
    activeSignals += 1;
    reasons.push(`${originClicks}/${n} synthetic zero-coordinate clicks detected`);
    explainability.push({
      feature: 'Pointer Coordinate Distribution',
      weight: 0.25,
      verdict: `Synthetic origin (0,0) clicks (${originClicks}/${n})`,
    });
  } else {
    explainability.push({
      feature: 'Pointer Coordinate Distribution',
      weight: 0.25,
      verdict: 'Valid spatial click coordinates',
    });
  }

  if (instantRatio >= 0.65 && instantPressClicks >= 3) {
    score += 22;
    activeSignals += 1;
    reasons.push(`${instantPressClicks}/${n} clicks executed in <= 4ms press-release time`);
    explainability.push({
      feature: 'Mouse Button Dwell Latency',
      weight: 0.15,
      verdict: `Robotic <=4ms click actuation (${instantPressClicks}/${n})`,
    });
  }

  if (keystrokesInWindow === 0 && n >= 3) {
    score += 18;
    activeSignals += 1;
    reasons.push('Automated form/workflow clicks with zero keystroke dynamics');
    explainability.push({
      feature: 'Keystroke & Input Cadence',
      weight: 0.15,
      verdict: 'Zero keystroke events across automated workflow clicks',
    });
  } else if (flightStd !== null && flightStd < 12) {
    score += 16;
    activeSignals += 1;
    reasons.push(`Robotic constant typing interval (std=${flightStd.toFixed(1)}ms)`);
    explainability.push({
      feature: 'Keystroke & Input Cadence',
      weight: 0.15,
      verdict: `Uniform machine typing cadence (std=${flightStd.toFixed(1)}ms)`,
    });
  } else {
    explainability.push({
      feature: 'Keystroke & Input Cadence',
      weight: 0.15,
      verdict: 'Natural human keystroke dynamics',
    });
  }

  if (
    interClickIntervals.length >= 2 &&
    meanInterClick < 900 &&
    (meanApproach < 15 || stdInterClick < 220)
  ) {
    score += 12;
    activeSignals += 1;
    reasons.push(`Rapid automated click cadence (avg ${meanInterClick.toFixed(0)}ms between clicks)`);
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const isBot = finalScore >= 75 && n >= 3 && activeSignals >= 2;
  const securityAction = isBot
    ? 'BANNED (Automated Script / Bot Detected)'
    : finalScore >= 45
    ? 'CHALLENGE (Elevated Velocity)'
    : 'ALLOW (Normal Access)';
  const summaryReason = isBot
    ? reasons.slice(0, 3).join('; ') || 'Automated mouse-clicking pattern detected'
    : finalScore >= 45
    ? reasons.slice(0, 2).join('; ')
    : '';

  return {
    risk_score: finalScore,
    is_bot: isBot,
    reason: summaryReason,
    security_action: securityAction,
    explainability: explainability.slice(0, 4),
    stats: {
      total_clicks: totalClicks,
      recent_pointer_clicks: n,
      zero_approach_clicks: zeroApproachClicks,
      teleport_clicks: teleportClicks,
      origin_clicks: originClicks,
      instant_press_clicks: instantPressClicks,
      keystrokes: totalKeystrokes,
      keystrokes_in_window: keystrokesInWindow,
      mouse_events: totalMouseMoves,
      scrolls: totalScrolls,
      mean_inter_click_ms: Math.round(meanInterClick * 10) / 10,
    },
  };
}

const CFG_SESSION_TOKEN = '__rs_cfg_detection_enabled__';
const BAN_TOKEN_PREFIX = '__rs_ban_';
const LOG_TOKEN_PREFIX = '__rs_log_';
const SENTINEL_EXPIRY = '2099-01-01T00:00:00.000Z';

function parseJsonSafe(raw, fallback = null) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function validDbUserId(userId) {
  const n = Number(userId);
  if (!Number.isFinite(n) || n <= 0 || n === 990001 || n === 990099) return null;
  return n;
}

async function persistAuditLog(supabase, { userId, username, sessionToken = '', riskScore = 0, verdict, reason, evidence = {}, createdAt }) {
  if (!supabase) return;
  const nowIso = createdAt || new Date().toISOString();
  const dbUid = validDbUserId(userId);
  let savedToLogsTable = false;
  try {
    const { error } = await supabase.from('detection_logs').insert({
      user_id: dbUid,
      username,
      session_token: sessionToken || '',
      risk_score: Math.round(safeNum(riskScore, 0)),
      verdict,
      reason,
      evidence_json: evidence || {},
    });
    if (!error) {
      savedToLogsTable = true;
    }
  } catch {}

  if (!savedToLogsTable) {
    try {
      const rand = Math.random().toString(36).slice(2, 8);
      await supabase.from('active_sessions').insert({
        session_token: `${LOG_TOKEN_PREFIX}${Date.now()}_${rand}`,
        user_id: dbUid,
        username: username || 'system',
        role: 'rs_log',
        risk_score: Math.round(safeNum(riskScore, 0)),
        security_action: JSON.stringify({
          verdict,
          reason,
          evidence: evidence || {},
          created_at: nowIso,
        }),
        is_revoked: true,
        expires_at: SENTINEL_EXPIRY,
        last_active: nowIso,
      });
    } catch {}
  }
}

export async function getDetectionSetting() {
  const supabase = getSupabaseClient();
  if (supabase) {
    // 1. Primary: system_settings table (when supabase_detection_migration.sql has been applied)
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('key, value, updated_at, updated_by')
        .eq('key', 'bot_detection_enabled')
        .maybeSingle();
      if (!error && data) {
        const val = String(data.value).trim().toLowerCase();
        const enabled = ['1', 'true', 'yes', 'on', 'enabled'].includes(val);
        mem.enabled = enabled;
        mem.updatedAt = data.updated_at || mem.updatedAt;
        mem.updatedBy = data.updated_by || 'system';
        return {
          enabled,
          updated_at: data.updated_at || null,
          updated_by: data.updated_by || 'system',
        };
      }
    } catch {}

    // 2. Shared cross-lambda fallback: active_sessions sentinel row (works out-of-the-box on step6e schema)
    try {
      const { data, error } = await supabase
        .from('active_sessions')
        .select('risk_score, username, security_action, last_active')
        .eq('session_token', CFG_SESSION_TOKEN)
        .maybeSingle();
      if (!error) {
        if (data) {
          const parsed = parseJsonSafe(data.security_action, null);
          const enabled = parsed && typeof parsed.enabled === 'boolean'
            ? parsed.enabled
            : Number(data.risk_score) !== 0;
          const updatedAt = parsed?.updated_at || data.last_active || null;
          const updatedBy = parsed?.updated_by || data.username || 'admin';
          mem.enabled = enabled;
          mem.updatedAt = updatedAt;
          mem.updatedBy = updatedBy;
          return { enabled, updated_at: updatedAt, updated_by: updatedBy };
        }
        // Authoritative default when Supabase is reachable and no toggle row has been written yet
        mem.enabled = true;
        mem.updatedBy = 'system';
        return { enabled: true, updated_at: null, updated_by: 'system' };
      }
    } catch {}
  }
  return {
    enabled: mem.enabled,
    updated_at: mem.updatedAt,
    updated_by: mem.updatedBy,
  };
}

export async function setDetectionEnabled(enabled, updatedBy = 'admin') {
  const nowIso = new Date().toISOString();
  const actor = updatedBy || 'admin';
  mem.enabled = Boolean(enabled);
  mem.updatedAt = nowIso;
  mem.updatedBy = actor;

  const logEntry = {
    id: Date.now(),
    user_id: null,
    username: actor,
    session_token: '',
    risk_score: 0,
    verdict: mem.enabled ? 'DETECTION_ENABLED' : 'DETECTION_DISABLED',
    reason: `Detection system ${mem.enabled ? 'enabled' : 'disabled'} by admin (${actor})`,
    created_at: nowIso,
  };
  mem.logs.unshift(logEntry);
  mem.logs = mem.logs.slice(0, 100);

  const supabase = getSupabaseClient();
  if (supabase) {
    // 1. Primary: system_settings
    try {
      await supabase.from('system_settings').upsert({
        key: 'bot_detection_enabled',
        value: mem.enabled ? '1' : '0',
        updated_at: nowIso,
        updated_by: actor,
      });
    } catch {}

    // 2. Always persist to shared active_sessions sentinel so ALL serverless lambdas stay 100% consistent
    try {
      await supabase.from('active_sessions').upsert(
        {
          session_token: CFG_SESSION_TOKEN,
          user_id: null,
          username: actor,
          role: 'rs_config',
          risk_score: mem.enabled ? 1 : 0,
          security_action: JSON.stringify({
            enabled: mem.enabled,
            updated_at: nowIso,
            updated_by: actor,
          }),
          is_revoked: true,
          expires_at: SENTINEL_EXPIRY,
          last_active: nowIso,
        },
        { onConflict: 'session_token' }
      );
    } catch {}

    await persistAuditLog(supabase, {
      userId: null,
      username: actor,
      riskScore: 0,
      verdict: logEntry.verdict,
      reason: logEntry.reason,
      createdAt: nowIso,
    });
  }

  return {
    enabled: mem.enabled,
    updated_at: nowIso,
    updated_by: actor,
  };
}

export function isMemBanned(username) {
  if (!username) return null;
  return mem.bannedByUsername.get(String(username).toLowerCase()) || null;
}

export async function getUserBanRecord(username) {
  if (!username) return null;
  const uKey = String(username).trim().toLowerCase();
  if (!uKey || uKey === 'admin') return null;

  const supabase = getSupabaseClient();
  if (!supabase) {
    return isMemBanned(uKey);
  }

  let checkedActiveSessions = false;
  // 1. Check shared active_sessions ban sentinel (authoritative across ALL Vercel Lambdas)
  try {
    const { data, error } = await supabase
      .from('active_sessions')
      .select('user_id, username, risk_score, security_action, last_active, created_at')
      .eq('session_token', `${BAN_TOKEN_PREFIX}${uKey}`)
      .maybeSingle();
    if (!error) {
      checkedActiveSessions = true;
      if (data) {
        const meta = parseJsonSafe(data.security_action, {}) || {};
        if (meta.banned !== false) {
          const banObj = {
            id: meta.userId || data.user_id || (uKey === 'testuser' ? 990001 : null),
            username: meta.username || data.username || username,
            fullName: meta.fullName || data.username || username,
            full_name: meta.fullName || data.username || username,
            email: meta.email || `${uKey}@railsecurix.com`,
            role: 'user',
            isBanned: true,
            is_banned: 1,
            bannedReason: meta.reason || 'Automated mouse-clicking / script behavior detected.',
            banned_reason: meta.reason || 'Automated mouse-clicking / script behavior detected.',
            bannedAt: meta.bannedAt || data.last_active || data.created_at || null,
            banned_at: meta.bannedAt || data.last_active || data.created_at || null,
            detectionScore: Math.round(safeNum(meta.score ?? data.risk_score, 95)),
            detection_score: Math.round(safeNum(meta.score ?? data.risk_score, 95)),
            bannedBy: meta.bannedBy || 'Mouse-Click Detection System',
            banned_by: meta.bannedBy || 'Mouse-Click Detection System',
          };
          mem.bannedByUsername.set(uKey, banObj);
          return banObj;
        }
      }
    }
  } catch {}

  // 2. Also check users.is_banned (when migration SQL has been run)
  try {
    const { data: uRow, error } = await supabase
      .from('users')
      .select('id, username, full_name, email, role, is_banned, banned_reason, banned_at, detection_score, banned_by')
      .ilike('username', username)
      .maybeSingle();
    if (!error && uRow && uRow.is_banned) {
      return {
        id: uRow.id,
        username: uRow.username,
        fullName: uRow.full_name || uRow.username,
        full_name: uRow.full_name || uRow.username,
        email: uRow.email,
        role: uRow.role || 'user',
        isBanned: true,
        is_banned: 1,
        bannedReason: uRow.banned_reason || 'Automated mouse-clicking / script behavior detected.',
        banned_reason: uRow.banned_reason || 'Automated mouse-clicking / script behavior detected.',
        bannedAt: uRow.banned_at || null,
        banned_at: uRow.banned_at || null,
        detectionScore: uRow.detection_score || 95,
        detection_score: uRow.detection_score || 95,
        bannedBy: uRow.banned_by || 'Mouse-Click Detection System',
        banned_by: uRow.banned_by || 'Mouse-Click Detection System',
      };
    }
  } catch {}

  // If Supabase authoritative lookup succeeded and confirmed NOT banned, evict stale local RAM ban
  if (checkedActiveSessions) {
    mem.bannedByUsername.delete(uKey);
    return null;
  }

  return isMemBanned(uKey);
}

export async function banUserAccount({
  userId,
  username,
  fullName,
  email,
  role = 'user',
  reason,
  riskScore = 95,
  bannedBy = 'Mouse-Click Detection System',
  sessionToken = '',
  evidence = {},
}) {
  if (!username || role === 'admin') return null;
  const uKey = String(username).trim().toLowerCase();
  const nowIso = new Date().toISOString();
  const score = Math.round(safeNum(riskScore, 95));
  const banObj = {
    id: userId,
    username,
    fullName: fullName || username,
    full_name: fullName || username,
    email: email || `${uKey}@railsecurix.com`,
    role,
    isBanned: true,
    is_banned: 1,
    bannedReason: reason,
    banned_reason: reason,
    bannedAt: nowIso,
    banned_at: nowIso,
    detectionScore: score,
    detection_score: score,
    bannedBy,
    banned_by: bannedBy,
  };
  mem.bannedByUsername.set(uKey, banObj);

  const logEntry = {
    id: Date.now(),
    user_id: userId || null,
    username,
    session_token: sessionToken || '',
    risk_score: score,
    verdict: 'BOT_DETECTED_BANNED',
    reason,
    evidence,
    created_at: nowIso,
  };
  mem.logs.unshift(logEntry);
  mem.logs = mem.logs.slice(0, 100);

  const supabase = getSupabaseClient();
  if (supabase) {
    const dbUid = validDbUserId(userId);
    const banPayload = {
      is_banned: true,
      banned_reason: reason,
      banned_at: nowIso,
      detection_score: score,
      banned_by: bannedBy,
    };

    // 1. Try updating public.users (succeeds when supabase_detection_migration.sql has been applied)
    let resolvedDbUid = dbUid;
    try {
      if (dbUid) {
        const { data } = await supabase
          .from('users')
          .update(banPayload)
          .eq('id', dbUid)
          .select('id')
          .maybeSingle();
        if (data?.id) resolvedDbUid = data.id;
      } else {
        const { data } = await supabase
          .from('users')
          .update(banPayload)
          .ilike('username', username)
          .select('id')
          .maybeSingle();
        if (data?.id) {
          resolvedDbUid = data.id;
          banObj.id = data.id;
        }
      }
    } catch {}

    // If user id wasn't known yet, look up id in public.users without requiring is_banned column
    if (!resolvedDbUid) {
      try {
        const { data } = await supabase
          .from('users')
          .select('id, full_name, email')
          .ilike('username', username)
          .maybeSingle();
        if (data?.id) {
          resolvedDbUid = data.id;
          banObj.id = data.id;
          if (data.full_name) {
            banObj.fullName = data.full_name;
            banObj.full_name = data.full_name;
          }
          if (data.email) banObj.email = data.email;
        }
      } catch {}
    }

    // 2. ALWAYS persist shared ban sentinel in public.active_sessions so ALL Lambdas + Admin Panel see it immediately
    try {
      await supabase.from('active_sessions').upsert(
        {
          session_token: `${BAN_TOKEN_PREFIX}${uKey}`,
          user_id: resolvedDbUid,
          username,
          role: 'rs_ban',
          risk_score: score,
          security_action: JSON.stringify({
            banned: true,
            userId: resolvedDbUid || banObj.id || null,
            username,
            fullName: banObj.fullName,
            email: banObj.email,
            reason,
            bannedAt: nowIso,
            bannedBy,
            score,
          }),
          is_revoked: true,
          expires_at: SENTINEL_EXPIRY,
          last_active: nowIso,
        },
        { onConflict: 'session_token' }
      );
    } catch (e) {
      console.warn('[Detector] active_sessions ban sentinel upsert failed:', e?.message || e);
    }

    // 3. Revoke all active login sessions for this user immediately
    try {
      await supabase
        .from('active_sessions')
        .update({
          risk_score: score,
          security_action: 'BANNED (Automated Bot Detected)',
          is_revoked: true,
        })
        .ilike('username', username)
        .eq('is_revoked', false);
    } catch {}

    // 4. Persist audit log (detection_logs or active_sessions rs_log fallback)
    await persistAuditLog(supabase, {
      userId: resolvedDbUid,
      username,
      sessionToken,
      riskScore: score,
      verdict: 'BOT_DETECTED_BANNED',
      reason,
      evidence,
      createdAt: nowIso,
    });
  }

  return banObj;
}

export async function unbanUserAccount(userId, unbannedBy = 'admin', usernameHint = '') {
  const supabase = getSupabaseClient();
  let targetUsername = (usernameHint || '').trim() || null;
  let unbannedRow = null;

  const clearFields = {
    is_banned: false,
    banned_reason: '',
    banned_at: null,
    detection_score: 0,
    banned_by: '',
  };

  if (supabase) {
    try {
      let found = null;
      const dbUid = validDbUserId(userId);
      if (dbUid) {
        const { data } = await supabase
          .from('users')
          .select('id, username, full_name, email, role, created_at')
          .eq('id', dbUid)
          .maybeSingle();
        found = data;
      }
      if (!found && targetUsername) {
        const { data } = await supabase
          .from('users')
          .select('id, username, full_name, email, role, created_at')
          .ilike('username', targetUsername)
          .maybeSingle();
        found = data;
      }
      // Also check active_sessions rs_ban sentinels by user_id or username
      if (!found) {
        const { data: banRows } = await supabase
          .from('active_sessions')
          .select('user_id, username, security_action')
          .eq('role', 'rs_ban');
        if (Array.isArray(banRows)) {
          const matched = banRows.find((r) => {
            const meta = parseJsonSafe(r.security_action, {}) || {};
            return (
              (Number.isFinite(userId) && (String(r.user_id) === String(userId) || String(meta.userId) === String(userId))) ||
              (targetUsername && String(r.username || '').toLowerCase() === targetUsername.toLowerCase())
            );
          });
          if (matched) {
            const meta = parseJsonSafe(matched.security_action, {}) || {};
            targetUsername = matched.username || meta.username;
            unbannedRow = {
              id: matched.user_id || meta.userId || userId || 990001,
              username: targetUsername,
              fullName: meta.fullName || targetUsername,
              email: meta.email || `${String(targetUsername).toLowerCase()}@railsecurix.com`,
              role: 'user',
              createdAt: null,
              isBanned: false,
            };
          }
        }
      }
      if (found) {
        targetUsername = found.username;
        try {
          await supabase.from('users').update(clearFields).eq('id', found.id);
        } catch {}
        unbannedRow = {
          id: found.id,
          username: found.username,
          fullName: found.full_name,
          email: found.email,
          role: found.role || 'user',
          createdAt: found.created_at || null,
          isBanned: false,
        };
      }
      if (targetUsername) {
        try {
          await supabase
            .from('active_sessions')
            .delete()
            .eq('session_token', `${BAN_TOKEN_PREFIX}${targetUsername.toLowerCase()}`);
        } catch {}
      }
    } catch {}
  }

  for (const [key, val] of mem.bannedByUsername.entries()) {
    if (
      (Number.isFinite(userId) && String(val.id) === String(userId)) ||
      (targetUsername && key === targetUsername.toLowerCase())
    ) {
      if (!unbannedRow) {
        unbannedRow = { ...val, isBanned: false, is_banned: 0, bannedReason: '', banned_reason: '' };
      }
      targetUsername = val.username;
      mem.bannedByUsername.delete(key);
    }
  }

  if (!unbannedRow && targetUsername) {
    unbannedRow = {
      id: Number.isFinite(userId) ? userId : 990001,
      username: targetUsername,
      fullName: targetUsername,
      email: `${targetUsername.toLowerCase()}@railsecurix.com`,
      role: 'user',
      isBanned: false,
    };
  }

  if (!unbannedRow) return null;

  const nowIso = new Date().toISOString();
  const actor = unbannedBy || 'admin';
  mem.logs.unshift({
    id: Date.now(),
    user_id: unbannedRow.id || null,
    username: unbannedRow.username,
    session_token: '',
    risk_score: 0,
    verdict: 'UNBANNED_BY_ADMIN',
    reason: `Account unbanned by admin (${actor})`,
    created_at: nowIso,
  });
  mem.logs = mem.logs.slice(0, 100);

  if (supabase) {
    await persistAuditLog(supabase, {
      userId: unbannedRow.id,
      username: unbannedRow.username,
      riskScore: 0,
      verdict: 'UNBANNED_BY_ADMIN',
      reason: `Account unbanned by admin (${actor})`,
      createdAt: nowIso,
    });
  }

  return unbannedRow;
}

export async function getAdminUsersAndDetection() {
  const supabase = getSupabaseClient();
  let users = [];
  let logs = [];
  const dbBansByUsername = new Map();
  let supabaseReachable = false;

  if (supabase) {
    // 1. Read ALL authoritative ban sentinels from active_sessions (shared across every Lambda!)
    try {
      const { data: banRows, error } = await supabase
        .from('active_sessions')
        .select('id, user_id, username, risk_score, security_action, last_active, created_at')
        .eq('role', 'rs_ban')
        .order('last_active', { ascending: false });
      if (!error && Array.isArray(banRows)) {
        supabaseReachable = true;
        for (const r of banRows) {
          const meta = parseJsonSafe(r.security_action, {}) || {};
          if (meta.banned === false) continue;
          const uname = meta.username || r.username;
          if (!uname) continue;
          const uKey = String(uname).trim().toLowerCase();
          dbBansByUsername.set(uKey, {
            id: meta.userId || r.user_id || (uKey === 'testuser' ? 990001 : 990000 + (Number(r.id) % 10000)),
            username: uname,
            fullName: meta.fullName || uname,
            full_name: meta.fullName || uname,
            email: meta.email || `${uKey}@railsecurix.com`,
            role: 'user',
            isBanned: true,
            is_banned: 1,
            bannedReason: meta.reason || 'Automated mouse-clicking / script behavior detected.',
            banned_reason: meta.reason || 'Automated mouse-clicking / script behavior detected.',
            bannedAt: meta.bannedAt || r.last_active || r.created_at || null,
            banned_at: meta.bannedAt || r.last_active || r.created_at || null,
            detectionScore: Math.round(safeNum(meta.score ?? r.risk_score, 95)),
            detection_score: Math.round(safeNum(meta.score ?? r.risk_score, 95)),
            bannedBy: meta.bannedBy || 'Mouse-Click Detection System',
            banned_by: meta.bannedBy || 'Mouse-Click Detection System',
          });
        }
      }
    } catch {}

    // 2. Read audit logs: primary detection_logs table, fallback active_sessions (role = 'rs_log')
    let loadedLogs = false;
    try {
      const { data: dbLogs, error } = await supabase
        .from('detection_logs')
        .select('*')
        .order('id', { ascending: false })
        .limit(50);
      if (!error && Array.isArray(dbLogs)) {
        logs = dbLogs;
        loadedLogs = true;
      }
    } catch {}

    if (!loadedLogs) {
      try {
        const { data: sessLogs, error } = await supabase
          .from('active_sessions')
          .select('id, user_id, username, risk_score, security_action, created_at, last_active')
          .eq('role', 'rs_log')
          .order('id', { ascending: false })
          .limit(50);
        if (!error && Array.isArray(sessLogs)) {
          logs = sessLogs.map((r) => {
            const meta = parseJsonSafe(r.security_action, {}) || {};
            return {
              id: r.id,
              user_id: r.user_id || null,
              username: r.username || 'system',
              session_token: '',
              risk_score: r.risk_score || 0,
              verdict: meta.verdict || 'BOT_DETECTED_BANNED',
              reason: meta.reason || '',
              evidence: meta.evidence || {},
              created_at: meta.created_at || r.last_active || r.created_at || null,
            };
          });
          loadedLogs = true;
        }
      } catch {}
    }

    // 3. Booking counts per user
    let bookingCountByUserId = new Map();
    try {
      const { data: bRows } = await supabase.from('bookings').select('user_id');
      if (Array.isArray(bRows)) {
        for (const r of bRows) {
          const key = String(r.user_id);
          bookingCountByUserId.set(key, (bookingCountByUserId.get(key) || 0) + 1);
        }
      }
    } catch {}

    // 4. Read all users from public.users and merge with authoritative ban records
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        supabaseReachable = true;
        users = data.map((u) => {
          const uKey = String(u.username || '').toLowerCase();
          const sentinelBan = dbBansByUsername.get(uKey) || null;
          const dbColBanned = Boolean(u.is_banned);
          const banned = (u.role || 'user') !== 'admin' && (dbColBanned || Boolean(sentinelBan));
          if (!banned) {
            mem.bannedByUsername.delete(uKey);
          }
          return {
            id: u.id,
            username: u.username,
            fullName: u.full_name || u.username,
            full_name: u.full_name || u.username,
            email: u.email,
            role: u.role || 'user',
            createdAt: u.created_at || null,
            created_at: u.created_at || null,
            totalBookings: bookingCountByUserId.get(String(u.id)) || 0,
            isBanned: banned,
            is_banned: banned ? 1 : 0,
            bannedReason: u.banned_reason || sentinelBan?.bannedReason || '',
            banned_reason: u.banned_reason || sentinelBan?.bannedReason || '',
            bannedAt: u.banned_at || sentinelBan?.bannedAt || null,
            banned_at: u.banned_at || sentinelBan?.bannedAt || null,
            detectionScore: u.detection_score || sentinelBan?.detectionScore || 0,
            detection_score: u.detection_score || sentinelBan?.detectionScore || 0,
            bannedBy: u.banned_by || sentinelBan?.bannedBy || '',
            banned_by: u.banned_by || sentinelBan?.bannedBy || '',
          };
        });
      }
    } catch {}

    // 5. Include any banned demo/non-DB user (e.g. testuser) present in rs_ban sentinels
    for (const [uKey, sentinelBan] of dbBansByUsername.entries()) {
      if (!users.some((u) => String(u.username || '').toLowerCase() === uKey)) {
        users.unshift({ ...sentinelBan, totalBookings: 0 });
      }
    }
  }

  // Only fall back to local Lambda RAM when Supabase is NOT configured/reachable
  if (!supabaseReachable) {
    logs = [...mem.logs];
    for (const [, memBan] of mem.bannedByUsername.entries()) {
      if (!users.some((u) => u.username.toLowerCase() === memBan.username.toLowerCase())) {
        users.unshift(memBan);
      }
    }
  }

  const bannedUsers = users.filter((u) => u.isBanned);
  const setting = await getDetectionSetting();
  return {
    setting,
    users,
    bannedUsers,
    logs: logs.slice(0, 50),
  };
}

export function getTelemetryState(sessionKey) {
  if (!mem.telemetryCache.has(sessionKey)) {
    mem.telemetryCache.set(sessionKey, {
      keystrokes: 0,
      mouse_events: 0,
      clicks: 0,
      scrolls: 0,
      click_history: [],
      flight_times: [],
    });
  }
  return mem.telemetryCache.get(sessionKey);
}
