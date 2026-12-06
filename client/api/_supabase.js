/**
 * RailSecurix - Supabase & Security Utilities for Vercel Serverless Functions
 *
 * Provides safe, non-destructive Supabase client helpers, scrypt password hashing
 * compatible with Python/Werkzeug, Brevo transactional email delivery, and session management.
 */

let createClient = null;
try {
  const supabaseMod = await import('@supabase/supabase-js');
  createClient = supabaseMod.createClient;
} catch {
  createClient = null;
}
import crypto from 'node:crypto';

export const SUPABASE_DEFAULT_URL = 'https://siregnigyxceylxbzzow.supabase.co';

export function getSupabaseUrl() {
  return (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    SUPABASE_DEFAULT_URL
  ).trim();
}

export function getSupabaseKey() {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
}

export function isSupabaseConfigured() {
  const url = getSupabaseUrl();
  const key = getSupabaseKey();
  if (!url || !key) return false;
  if (key.includes('PASTE_MY_SUPABASE_PUBLISHABLE_KEY_HERE') || key.startsWith('[')) {
    return false;
  }
  return true;
}

let _supabaseClient = null;

export function getSupabaseClient() {
  if (!createClient || !isSupabaseConfigured()) {
    return null;
  }
  if (!_supabaseClient) {
    const url = getSupabaseUrl();
    const key = getSupabaseKey();
    _supabaseClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return _supabaseClient;
}

// --------------------------------------------------------------------------
// Password Hashing (Werkzeug Scrypt Compatibility)
// Format: scrypt:32768:8:1$<salt_hex>$<hash_hex>
// --------------------------------------------------------------------------
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derivedKey = crypto.scryptSync(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt:32768:8:1$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !password) return false;

  // Handle Werkzeug scrypt format
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split('$');
    if (parts.length === 3) {
      const config = parts[0].split(':');
      const N = parseInt(config[1], 10) || 32768;
      const r = parseInt(config[2], 10) || 8;
      const p = parseInt(config[3], 10) || 1;
      const salt = Buffer.from(parts[1], 'hex');
      const expectedKey = Buffer.from(parts[2], 'hex');

      try {
        const derivedKey = crypto.scryptSync(password, salt, expectedKey.length, {
          N,
          r,
          p,
          maxmem: 64 * 1024 * 1024,
        });
        return crypto.timingSafeEqual(derivedKey, expectedKey);
      } catch (e) {
        return false;
      }
    }
  }

  // Handle SHA-256 fallback (e.g. for legacy hashes)
  if (storedHash.startsWith('sha256$')) {
    const parts = storedHash.split('$');
    if (parts.length === 3) {
      const salt = parts[1];
      const expectedHash = parts[2];
      const hash = crypto.createHash('sha256').update(salt + password).digest('hex');
      return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(expectedHash, 'hex'));
    }
  }

  // Handle test accounts in mock / disconnected mode
  if (password === storedHash) {
    return true;
  }

  return false;
}

// --------------------------------------------------------------------------
// Email OTP Verification Helpers
// --------------------------------------------------------------------------
export function hashOtp(otp, salt) {
  return crypto.createHash('sha256').update(salt + otp.trim()).digest('hex');
}

export function generateSecureOtp(length = 6) {
  const digits = '0123456789';
  let otp = '';
  for (let i = 0; i < length; i++) {
    const randIdx = crypto.randomInt(0, digits.length);
    otp += digits[randIdx];
  }
  return otp;
}

export async function sendOtpBrevo(toEmail, otp, purpose = 'registration', username = '', password = '') {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const senderEmail = (
    process.env.BREVO_SENDER_EMAIL ||
    process.env.BREVO_FROM_EMAIL ||
    'mirzayounishussain786@gmail.com'
  ).trim();
  const senderName = (
    process.env.BREVO_SENDER_NAME ||
    process.env.BREVO_FROM_NAME ||
    'RailSecuriX'
  ).trim();

  const isRegistration = (purpose === 'registration');
  const isReset = (purpose === 'password_reset' || purpose === 'reset_password' || purpose === 'forgot_password');

  let subjectTitle = 'Identity Verification Required';
  let actionText = 'verify your RailSecurix account';
  let credentialsBoxHtml = '';
  let credentialsBoxPlain = '';
  let subjectPrefix = 'Verification Code';

  if (isRegistration) {
    subjectTitle = 'Email Verification Required';
    actionText = 'complete your traveler account registration';
    subjectPrefix = 'Verification Code';
    credentialsBoxHtml = `
      <!-- Account Credentials Summary Box -->
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px 20px; margin: 24px 0;">
        <span style="display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; font-weight: 700; color: #475569; margin-bottom: 10px;">Your Chosen Account Credentials</span>
        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
          <tr>
            <td style="color: #64748b; padding: 5px 0; width: 110px; font-weight: 600;">Username:</td>
            <td style="color: #0b2144; font-weight: 700; font-family: monospace; font-size: 14px;">${username || '—'}</td>
          </tr>
          <tr>
            <td style="color: #64748b; padding: 5px 0; width: 110px; font-weight: 600;">Password:</td>
            <td style="color: #0b2144; font-weight: 700; font-family: monospace; font-size: 14px;">${password || '—'}</td>
          </tr>
        </table>
        <span style="display: block; font-size: 11px; color: #94a3b8; margin-top: 8px;">Please save these credentials safely. You will use them to sign in after verification.</span>
      </div>`;
    credentialsBoxPlain = `\nYour Chosen Account Credentials:\n- Username: ${username || '—'}\n- Password: ${password || '—'}\n`;
  } else if (isReset) {
    subjectTitle = 'Password Reset Verification';
    actionText = 'reset your RailSecurix account password';
    subjectPrefix = 'Password Reset Code';
    credentialsBoxHtml = `
      <!-- Registered Account Details Box -->
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px 20px; margin: 24px 0;">
        <span style="display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; font-weight: 700; color: #475569; margin-bottom: 10px;">Registered Account Details</span>
        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
          <tr>
            <td style="color: #64748b; padding: 5px 0; width: 110px; font-weight: 600;">Username:</td>
            <td style="color: #0b2144; font-weight: 700; font-family: monospace; font-size: 14px;">${username || '—'}</td>
          </tr>
          <tr>
            <td style="color: #64748b; padding: 5px 0; width: 110px; font-weight: 600;">Registered Email:</td>
            <td style="color: #0b2144; font-weight: 700; font-size: 13px;">${toEmail || '—'}</td>
          </tr>
        </table>
        <span style="display: block; font-size: 11px; color: #94a3b8; margin-top: 8px;">Use your registered username above along with your new password to sign in after reset.</span>
      </div>`;
    credentialsBoxPlain = `\nRegistered Account Details:\n- Username: ${username || '—'}\n- Registered Email: ${toEmail || '—'}\n`;
  }

  const plainText = `RailSecurix - ${subjectTitle}\n\n` +
    `Your one-time verification code (OTP) is: ${otp}\n` +
    `${credentialsBoxPlain}\n` +
    `Enter this code within 5 minutes to ${actionText}.\n` +
    `If you did not request this verification, please ignore this email.\n\n` +
    `RailSecurix Security Team\n` +
    `Simulated Online Railway Booking & Behavioral Cybersecurity System\n`;

  const htmlContent = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>RailSecurix Verification</title></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #0f172a;">
  <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);">
    <div style="background: #0b2144; padding: 24px 32px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 800;">RailSecurix</h1>
      <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 12px;">Secure Railway Reservation Portal</p>
    </div>
    <div style="padding: 32px;">
      <h2 style="font-size: 18px; font-weight: 700; color: #0b2144; margin-top: 0;">${subjectTitle}</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #475569;">
        Thank you for choosing RailSecurix. Use the one-time verification code below to ${actionText}:
      </p>
      <div style="background: #f8fafc; border: 2px dashed #0b2144; border-radius: 12px; padding: 18px; text-align: center; margin: 24px 0;">
        <span style="display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 700; color: #64748b; margin-bottom: 6px;">One-Time Verification Code</span>
        <span style="display: block; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0b2144; font-family: monospace;">${otp}</span>
        <span style="display: block; font-size: 12px; color: #f95c19; font-weight: 600; margin-top: 6px;">Valid for 5 minutes only</span>
      </div>
${credentialsBoxHtml}
      <p style="font-size: 12px; line-height: 1.5; color: #64748b; margin: 20px 0 0 0;">
        For your security, never share this code with anyone. RailSecurix staff will never ask for your verification code. If you did not initiate this request, you can safely disregard this message.
      </p>
    </div>
    <div style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 32px; text-align: center; font-size: 11px; color: #94a3b8;">
      &copy; 2026 RailSecurix &bull; AI-Secured Behavioral Cybersecurity Architecture
    </div>
  </div>
</body>
</html>`;

  if (!apiKey) {
    // Unconfigured Brevo API key: Local development fallback
    return {
      delivered: false,
      provider: 'console',
      status: 'unconfigured',
      devOtp: otp,
      message: 'Brevo API key not configured. OTP generated for local console.',
    };
  }

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        'User-Agent': 'RailSecurix/2.0',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: toEmail }],
        subject: `RailSecurix - ${subjectPrefix}: ${otp}`,
        htmlContent,
        textContent: plainText,
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      return {
        delivered: false,
        provider: 'brevo',
        status: 'error',
        error: `Brevo HTTP ${response.status}: ${errBody}`,
      };
    }

    const resData = await response.json().catch(() => ({}));
    return {
      delivered: true,
      provider: 'brevo',
      messageId: resData.messageId || 'sent',
      status: 'sent',
    };
  } catch (err) {
    return {
      delivered: false,
      provider: 'brevo',
      status: 'error',
      error: err.message,
    };
  }
}

// --------------------------------------------------------------------------
// Session Cookie and Token Management
// --------------------------------------------------------------------------
export function extractSessionToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }

  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader.match(/railsim_session=([^;]+)/);
  if (match) {
    return decodeURIComponent(match[1]).trim();
  }
  return null;
}

export function setSessionCookie(res, token) {
  const isSecure = process.env.NODE_ENV === 'production';
  const cookieFlags = [
    `railsim_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=86400',
  ];
  if (isSecure) {
    cookieFlags.push('Secure');
  }
  res.setHeader('Set-Cookie', cookieFlags.join('; '));
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'railsim_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

export async function resolveUserFromSession(sessionToken) {
  if (!sessionToken) return null;

  // 1. Try Supabase query against active_sessions + users
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data: sessionData, error: sessErr } = await supabase
        .from('active_sessions')
        .select('session_token, user_id, expires_at, is_revoked, users(*)')
        .eq('session_token', sessionToken)
        .eq('is_revoked', false)
        .gt('expires_at', new Date().toISOString())
        .single();

      if (!sessErr && sessionData && sessionData.users) {
        const u = sessionData.users;
        return {
          id: u.id,
          username: u.username,
          fullName: u.full_name,
          email: u.email,
          role: u.role || 'user',
          createdAt: u.created_at || null,
          phone: u.phone || '',
          address: u.address || '',
          isBanned: Boolean(u.is_banned),
          bannedReason: u.banned_reason || '',
          bannedAt: u.banned_at || null,
          detectionScore: u.detection_score || 0,
          sessionToken,
        };
      }
    } catch {
      // ignore and fallback
    }
  }

  // 2. Try JSON cookie payload (backward compatibility for test/mock sessions)
  try {
    const parsed = JSON.parse(sessionToken);
    if (parsed && parsed.id && parsed.username) {
      let dbExtra = {};
      if (supabase && parsed.id !== 990001 && parsed.id !== 990099 && !parsed.isDemo) {
        try {
          const { data: freshUser } = await supabase
            .from('users')
            .select('*')
            .eq('id', parsed.id)
            .maybeSingle();
          if (freshUser) {
            dbExtra = {
              createdAt: freshUser.created_at || null,
              phone: freshUser.phone || parsed.phone || '',
              address: freshUser.address || parsed.address || '',
              isBanned: Boolean(freshUser.is_banned),
              bannedReason: freshUser.banned_reason || '',
              bannedAt: freshUser.banned_at || null,
              detectionScore: freshUser.detection_score || 0,
            };
          }
        } catch {}
      }
      return {
        id: parsed.id,
        username: parsed.username,
        fullName: parsed.fullName || parsed.full_name || parsed.username,
        email: parsed.email || `${parsed.username}@example.com`,
        role: parsed.role || 'user',
        createdAt: dbExtra.createdAt ?? parsed.createdAt ?? parsed.created_at ?? null,
        phone: dbExtra.phone ?? parsed.phone ?? '',
        address: dbExtra.address ?? parsed.address ?? '',
        isBanned: Boolean(dbExtra.isBanned),
        bannedReason: dbExtra.bannedReason || '',
        bannedAt: dbExtra.bannedAt || null,
        detectionScore: dbExtra.detectionScore || 0,
        sessionToken,
      };
    }
  } catch {
    // not JSON
  }

  // 3. Fallback for static mock session tokens
  if (sessionToken === 'prod-session' || sessionToken === 'test-session') {
    return {
      id: 1,
      username: 'testuser',
      fullName: 'Test User',
      email: 'testuser@railsecurix.com',
      role: 'user',
      createdAt: null,
      isBanned: false,
      sessionToken,
    };
  }

  return null;
}

// --------------------------------------------------------------------------
// Authoritative Fare Recalculation Engine
// --------------------------------------------------------------------------
export const CLASS_INFO = {
  '1A': { name: '1A (AC First)', multiplier: 3.2 },
  '2A': { name: '2A (AC 2 Tier)', multiplier: 2.1 },
  '3A': { name: '3A (AC 3 Tier)', multiplier: 1.5 },
  '3E': { name: '3E (AC 3 Economy)', multiplier: 1.35 },
  'CC': { name: 'CC (AC Chair Car)', multiplier: 1.25 },
  'EC': { name: 'EC (Exec Chair Car)', multiplier: 2.3 },
  'SL': { name: 'SL (Sleeper)', multiplier: 1.0 },
  '2S': { name: '2S (Second Sitting)', multiplier: 0.45 },
};

export const QUOTA_INFO = {
  'GN': { name: 'General', surcharge_pct: 0.0 },
  'TQ': { name: 'Tatkal', surcharge_pct: 0.25 },
  'PT': { name: 'Premium Tatkal', surcharge_pct: 0.45 },
  'LD': { name: 'Ladies', surcharge_pct: 0.0 },
};

export function calculateAuthoritativeFare(train, travelClass, quota, numPassengers = 1) {
  const normClass = (travelClass || '3A').toUpperCase();
  const normQuota = (quota || 'GN').toUpperCase();
  const cMeta = CLASS_INFO[normClass] || { multiplier: 1.0 };
  const qMeta = QUOTA_INFO[normQuota] || { surcharge_pct: 0.0 };

  const baseFare = Number(train?.fare_base || train?.fare || 650.0);
  const singleFare = Math.round((baseFare * cMeta.multiplier) * (1 + qMeta.surcharge_pct));
  const reservationFee = 40.0;
  const farePerPax = singleFare + reservationFee;
  const paxCount = Math.max(1, parseInt(numPassengers, 10) || 1);
  const totalFare = farePerPax * paxCount;

  return {
    base_fare: baseFare,
    travel_class: normClass,
    class_multiplier: cMeta.multiplier,
    quota: normQuota,
    quota_surcharge_pct: qMeta.surcharge_pct,
    fare_per_passenger: farePerPax,
    reservation_fee_per_pax: reservationFee,
    num_passengers: paxCount,
    total_fare: totalFare,
  };
}
