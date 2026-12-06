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

export async function getDetectionSetting() {
  const supabase = getSupabaseClient();
  if (supabase) {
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
  }
  return {
    enabled: mem.enabled,
    updated_at: mem.updatedAt,
    updated_by: mem.updatedBy,
  };
}

export async function setDetectionEnabled(enabled, updatedBy = 'admin') {
  mem.enabled = Boolean(enabled);
  mem.updatedAt = new Date().toISOString();
  mem.updatedBy = updatedBy || 'admin';

  const logEntry = {
    id: Date.now(),
    user_id: null,
    username: updatedBy || 'admin',
    session_token: '',
    risk_score: 0,
    verdict: mem.enabled ? 'DETECTION_ENABLED' : 'DETECTION_DISABLED',
    reason: `Detection system ${mem.enabled ? 'enabled' : 'disabled'} by admin (${updatedBy || 'admin'})`,
    created_at: mem.updatedAt,
  };
  mem.logs.unshift(logEntry);
  mem.logs = mem.logs.slice(0, 100);

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      await supabase.from('system_settings').upsert({
        key: 'bot_detection_enabled',
        value: mem.enabled ? '1' : '0',
        updated_at: mem.updatedAt,
        updated_by: updatedBy || 'admin',
      });
    } catch {}
    try {
      await supabase.from('detection_logs').insert({
        user_id: null,
        username: logEntry.username,
        session_token: '',
        risk_score: 0,
        verdict: logEntry.verdict,
        reason: logEntry.reason,
        evidence_json: {},
      });
    } catch {}
  }

  return getDetectionSetting();
}

export function isMemBanned(username) {
  if (!username) return null;
  return mem.bannedByUsername.get(String(username).toLowerCase()) || null;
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
  const nowIso = new Date().toISOString();
  const banObj = {
    id: userId,
    username,
    fullName: fullName || username,
    full_name: fullName || username,
    email: email || `${username}@railsecurix.com`,
    role,
    isBanned: true,
    is_banned: 1,
    bannedReason: reason,
    banned_reason: reason,
    bannedAt: nowIso,
    banned_at: nowIso,
    detectionScore: Math.round(safeNum(riskScore, 95)),
    detection_score: Math.round(safeNum(riskScore, 95)),
    bannedBy,
    banned_by: bannedBy,
  };
  mem.bannedByUsername.set(username.toLowerCase(), banObj);

  const logEntry = {
    id: Date.now(),
    user_id: userId || null,
    username,
    session_token: sessionToken || '',
    risk_score: banObj.detectionScore,
    verdict: 'BOT_DETECTED_BANNED',
    reason,
    evidence,
    created_at: nowIso,
  };
  mem.logs.unshift(logEntry);
  mem.logs = mem.logs.slice(0, 100);

  const supabase = getSupabaseClient();
  if (supabase) {
    if (userId && userId !== 990001 && userId !== 990099) {
      try {
        await supabase
          .from('users')
          .update({
            is_banned: true,
            banned_reason: reason,
            banned_at: nowIso,
            detection_score: banObj.detectionScore,
            banned_by: bannedBy,
          })
          .eq('id', userId);
      } catch {}
    } else if (username) {
      try {
        await supabase
          .from('users')
          .update({
            is_banned: true,
            banned_reason: reason,
            banned_at: nowIso,
            detection_score: banObj.detectionScore,
            banned_by: bannedBy,
          })
          .ilike('username', username);
      } catch {}
    }
    if (sessionToken) {
      try {
        await supabase
          .from('active_sessions')
          .update({
            risk_score: banObj.detectionScore,
            security_action: 'BANNED (Automated Bot Detected)',
            is_revoked: true,
          })
          .eq('session_token', sessionToken);
      } catch {}
    }
    try {
      await supabase.from('detection_logs').insert({
        user_id: userId && userId !== 990001 && userId !== 990099 ? userId : null,
        username,
        session_token: sessionToken || '',
        risk_score: banObj.detectionScore,
        verdict: 'BOT_DETECTED_BANNED',
        reason,
        evidence_json: evidence || {},
      });
    } catch {}
  }

  return banObj;
}

export async function unbanUserAccount(userId, unbannedBy = 'admin') {
  const supabase = getSupabaseClient();
  let targetUsername = null;
  let unbannedRow = null;

  if (supabase) {
    try {
      const { data: found } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (found) {
        targetUsername = found.username;
        await supabase
          .from('users')
          .update({
            is_banned: false,
            banned_reason: '',
            banned_at: null,
            detection_score: 0,
            banned_by: '',
          })
          .eq('id', userId);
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
    } catch {}
  }

  for (const [key, val] of mem.bannedByUsername.entries()) {
    if (String(val.id) === String(userId) || (targetUsername && key === targetUsername.toLowerCase())) {
      if (!unbannedRow) {
        unbannedRow = { ...val, isBanned: false, is_banned: 0, bannedReason: '', banned_reason: '' };
      }
      targetUsername = val.username;
      mem.bannedByUsername.delete(key);
    }
  }

  if (!unbannedRow) return null;

  const nowIso = new Date().toISOString();
  mem.logs.unshift({
    id: Date.now(),
    user_id: userId,
    username: unbannedRow.username,
    session_token: '',
    risk_score: 0,
    verdict: 'UNBANNED_BY_ADMIN',
    reason: `Account unbanned by admin (${unbannedBy || 'admin'})`,
    created_at: nowIso,
  });
  mem.logs = mem.logs.slice(0, 100);

  if (supabase) {
    try {
      await supabase.from('detection_logs').insert({
        user_id: userId !== 990001 && userId !== 990099 ? userId : null,
        username: unbannedRow.username,
        session_token: '',
        risk_score: 0,
        verdict: 'UNBANNED_BY_ADMIN',
        reason: `Account unbanned by admin (${unbannedBy || 'admin'})`,
        evidence_json: {},
      });
    } catch {}
  }

  return unbannedRow;
}

export async function getAdminUsersAndDetection() {
  const supabase = getSupabaseClient();
  let users = [];

  if (supabase) {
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

    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        users = data.map((u) => {
          const memBan = isMemBanned(u.username);
          const banned = Boolean(u.is_banned) || Boolean(memBan);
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
            bannedReason: u.banned_reason || memBan?.bannedReason || '',
            banned_reason: u.banned_reason || memBan?.bannedReason || '',
            bannedAt: u.banned_at || memBan?.bannedAt || null,
            banned_at: u.banned_at || memBan?.bannedAt || null,
            detectionScore: u.detection_score || memBan?.detectionScore || 0,
            detection_score: u.detection_score || memBan?.detectionScore || 0,
            bannedBy: u.banned_by || memBan?.bannedBy || '',
            banned_by: u.banned_by || memBan?.bannedBy || '',
          };
        });
      }
    } catch {}
  }

  for (const [, memBan] of mem.bannedByUsername.entries()) {
    if (!users.some((u) => u.username.toLowerCase() === memBan.username.toLowerCase())) {
      users.unshift(memBan);
    }
  }

  const bannedUsers = users.filter((u) => u.isBanned);

  let logs = [...mem.logs];
  if (supabase) {
    try {
      const { data: dbLogs, error } = await supabase
        .from('detection_logs')
        .select('*')
        .order('id', { ascending: false })
        .limit(50);
      if (!error && Array.isArray(dbLogs) && dbLogs.length > 0) {
        logs = dbLogs;
      }
    } catch {}
  }

  const setting = await getDetectionSetting();
  return {
    setting,
    users,
    bannedUsers,
    logs,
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
