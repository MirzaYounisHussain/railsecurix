import { extractSessionToken, resolveUserFromSession } from '../_supabase.js';
import { isMemBanned } from '../_detector.js';

const memoryUsedUtrs = new Set();

export default async function handler(req, res) {
  // CORS & caching headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Cache-Control');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');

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

  const rawAction = req.query?.action || (req.url ? req.url.split('?')[0].split('/').filter(Boolean).pop() : '');
  const action = (Array.isArray(rawAction) ? rawAction[0] : rawAction).toLowerCase();

  try {
    // ------------------------------------------------------------------------
    // POST /api/bookings/create
    // ------------------------------------------------------------------------
    if (action === 'create') {
      const sessionToken = extractSessionToken(req);
      const user = sessionToken ? await resolveUserFromSession(sessionToken) : null;
      if (user && (user.isBanned || isMemBanned(user.username))) {
        const reason = user.bannedReason || isMemBanned(user.username)?.bannedReason || 'Automated script / bot activity detected.';
        return res.status(403).json({
          success: false,
          banned: true,
          username: user.username,
          bannedReason: reason,
          error: `Account '${user.username}' is banned: ${reason}`,
        });
      }

      const pnr = `24${Math.floor(10000000 + Math.random() * 90000000)}`;
      const bookingId = Math.floor(1000 + Math.random() * 9000);
      const bookingRef = `BK-${Date.now().toString(36).toUpperCase()}`;

      const passengersRaw = body.passengers || [{ name: 'Traveler', age: 30, gender: 'M' }];
      const travelClass = body.travelClass || '3A';

      const passengers = passengersRaw.map((p, idx) => ({
        name: p.name || `Passenger ${idx + 1}`,
        age: Number(p.age) || 30,
        gender: p.gender || 'M',
        berth_choice: p.berth || p.preferences || 'NO_PREF',
        seat_allocated: p.seat || `${travelClass}-${14 + idx} (Window Side)`,
        status: 'CNF'
      }));

      const totalFare = body.totalFare || (1250 * passengers.length);

      return res.status(200).json({
        success: true,
        pnr,
        bookingId,
        bookingRef,
        totalFare,
        status: 'CONFIRMED',
        passengers
      });
    }

    // ------------------------------------------------------------------------
    // POST /api/bookings/verify-utr
    // ------------------------------------------------------------------------
    if (action === 'verify-utr') {
      const utr = (body.utr || '').trim();
      const orderId = (body.orderId || '').trim();
      const amount = Number(body.amount) || 0;

      if (!utr || utr.length !== 12 || !/^\d{12}$/.test(utr) || new Set(utr).size <= 1) {
        return res.status(400).json({
          success: false,
          error: 'Verification Rejected: A valid 12-digit UPI UTR / Reference number is required to confirm payment.'
        });
      }

      if (memoryUsedUtrs.has(utr)) {
        return res.status(400).json({
          success: false,
          error: 'This 12-digit UTR number has already been used for another booking.'
        });
      }

      memoryUsedUtrs.add(utr);
      return res.status(200).json({
        success: true,
        message: 'UTR verified successfully.',
        transactionId: `TXN-UPI-${utr}`,
        utr,
        orderId,
        timestamp: new Date().toISOString()
      });
    }

    // ------------------------------------------------------------------------
    // POST /api/bookings/confirm-payment
    // ------------------------------------------------------------------------
    if (action === 'confirm-payment') {
      const transactionId = `TXN-${Date.now()}`;
      return res.status(200).json({
        success: true,
        transactionId,
        status: 'SUCCESS',
        gateway: 'SIMULATED_RAIL_GATEWAY',
        timestamp: new Date().toISOString()
      });
    }

    // ------------------------------------------------------------------------
    // GET /api/bookings/my-bookings
    // ------------------------------------------------------------------------
    if (action === 'my-bookings') {
      return res.status(200).json([]);
    }

    // ------------------------------------------------------------------------
    // GET /api/bookings/pnr/:pnr
    // ------------------------------------------------------------------------
    if (action === 'pnr' || req.url.includes('/bookings/pnr')) {
      const pnr = req.query?.pnr || (req.url ? req.url.split('/').filter(Boolean).pop() : '');
      return res.status(404).json({ success: false, error: `PNR ${pnr} not found in database.` });
    }

    return res.status(404).json({ success: false, error: `Booking endpoint '${action}' not found.` });
  } catch (err) {
    console.error('Bookings error:', err);
    return res.status(500).json({ success: false, error: 'Internal booking server error.' });
  }
}
