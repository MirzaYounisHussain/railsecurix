import {
  extractSessionToken,
  resolveUserFromSession,
  getSupabaseClient,
  hashPassword,
} from '../_supabase.js';
import { getUserBanRecord } from '../_detector.js';
import { normalizeQuota } from '../_data.js';

const memoryUsedUtrs = new Set();

const g = globalThis;
if (!g.__rs_bookings) {
  g.__rs_bookings = [];
}

function extractStationCode(stationStr, fallback = 'NDLS') {
  if (!stationStr) return fallback;
  const s = String(stationStr).trim().toUpperCase();
  if (s.includes(' - ')) {
    const parts = s.split(' - ').map((p) => p.trim()).filter(Boolean);
    const codeCandidate = parts.find((p) => /^[A-Z0-9]{2,5}$/.test(p));
    if (codeCandidate) return codeCandidate;
    return parts[0].slice(0, 5);
  }
  if (/^[A-Z0-9]{2,5}$/.test(s)) return s;
  return s.replace(/[^A-Z0-9]/g, '').slice(0, 5) || fallback;
}

function extractStationName(stationStr, fallbackCode) {
  if (!stationStr) return fallbackCode;
  const s = String(stationStr).trim();
  if (s.includes(' - ')) {
    const parts = s.split(' - ').map((p) => p.trim()).filter(Boolean);
    const namePart = parts.find((p) => !/^[A-Z0-9]{2,5}$/.test(p));
    if (namePart) return namePart;
  }
  return s;
}

function normalizeDate(rawDate) {
  if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(String(rawDate).trim())) {
    return String(rawDate).trim();
  }
  return new Date().toISOString().slice(0, 10);
}

async function resolveSupabaseUserId(supabase, user) {
  if (!supabase || !user) return null;
  if (user.id && Number(user.id) !== 990001 && Number(user.id) !== 990099) {
    try {
      const { data } = await supabase
        .from('users')
        .select('id')
        .eq('id', user.id)
        .maybeSingle();
      if (data?.id) return data.id;
    } catch {}
  }

  if (user.username) {
    try {
      const { data } = await supabase
        .from('users')
        .select('id')
        .ilike('username', user.username)
        .maybeSingle();
      if (data?.id) return data.id;
    } catch {}

    // Ensure demo/fallback account exists in public.users so bookings FK succeeds
    try {
      const { data: inserted } = await supabase
        .from('users')
        .insert({
          username: user.username,
          full_name: user.fullName || user.username,
          email: user.email || `${user.username.toLowerCase()}@railsecurix.com`,
          password_hash: hashPassword('TestUser@123'),
          role: user.role || 'user',
        })
        .select('id')
        .single();
      if (inserted?.id) return inserted.id;
    } catch {}
  }

  return null;
}

async function ensureTrainInSupabase(supabase, trainMeta) {
  if (!supabase) return trainMeta.trainId;

  // Check if train already exists by id or train_number
  try {
    const { data: existingById } = await supabase
      .from('trains')
      .select('id')
      .eq('id', trainMeta.trainId)
      .maybeSingle();
    if (existingById?.id) return existingById.id;

    const { data: existingByNum } = await supabase
      .from('trains')
      .select('id')
      .eq('train_number', trainMeta.trainNumber)
      .maybeSingle();
    if (existingByNum?.id) return existingByNum.id;
  } catch {}

  // Ensure both source & dest stations exist to satisfy trains FK
  const stationsToUpsert = [
    {
      code: trainMeta.sourceCode,
      name: trainMeta.sourceName,
      city: trainMeta.sourceName,
      state: 'India',
    },
    {
      code: trainMeta.destCode,
      name: trainMeta.destName,
      city: trainMeta.destName,
      state: 'India',
    },
  ];
  try {
    await supabase
      .from('stations')
      .upsert(stationsToUpsert, { onConflict: 'code', ignoreDuplicates: true });
  } catch {}

  try {
    const { data: upserted } = await supabase
      .from('trains')
      .upsert(
        {
          id: trainMeta.trainId,
          train_number: trainMeta.trainNumber,
          train_name: trainMeta.trainName,
          source_code: trainMeta.sourceCode,
          dest_code: trainMeta.destCode,
          source_station: trainMeta.sourceStation,
          dest_station: trainMeta.destStation,
          departure_time: trainMeta.departureTime,
          arrival_time: trainMeta.arrivalTime,
          duration: trainMeta.duration || '12h 00m',
          fare_base: trainMeta.baseFare,
          runs_on: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
          available_classes: ['1A', '2A', '3A', 'SL', 'CC'],
          total_seats: 72,
        },
        { onConflict: 'id' }
      )
      .select('id')
      .maybeSingle();
    if (upserted?.id) return upserted.id;
  } catch {}

  return trainMeta.trainId;
}

export default async function handler(req, res) {
  // CORS & caching headers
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
  const supabase = getSupabaseClient();

  try {
    // ------------------------------------------------------------------------
    // POST /api/bookings/create
    // ------------------------------------------------------------------------
    if (action === 'create') {
      const sessionToken = extractSessionToken(req);
      const user = sessionToken ? await resolveUserFromSession(sessionToken) : null;
      const userBan = user ? await getUserBanRecord(user.username) : null;
      if (user && (user.isBanned || userBan)) {
        const reason = user.bannedReason || userBan?.bannedReason || 'Automated script / bot activity detected.';
        return res.status(403).json({
          success: false,
          banned: true,
          username: user.username,
          bannedReason: reason,
          error: `Account '${user.username}' is banned: ${reason}`,
        });
      }

      const pnr = `24${Math.floor(10000000 + Math.random() * 90000000)}`;
      const fallbackBookingId = Math.floor(1000 + Math.random() * 900000);
      const bookingRef = `BK-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

      const passengersRaw = Array.isArray(body.passengers) && body.passengers.length > 0
        ? body.passengers
        : [{ name: user?.fullName || 'Traveler', age: 30, gender: 'M' }];
      const travelClass = String(body.travelClass || body.class || '3A').toUpperCase();
      const travelDate = normalizeDate(body.travelDate || body.date);
      const normQuota = normalizeQuota(body.quota || 'GN');

      const rawStatus = String(body.availabilityStatus || body.status || '').toUpperCase();
      const isWL = rawStatus.includes('WL');
      const dbStatus = isWL ? 'WAITLIST' : 'CONFIRMED';

      const coachMap = { '1A': 'H1', '2A': 'A1', '3A': 'B1', '3E': 'M1', 'CC': 'C2', 'EC': 'E1', 'SL': 'S3', '2S': 'D2' };
      const coachPrefix = isWL ? 'Not Assigned (WL)' : (coachMap[travelClass] || 'B1');

      const passengers = passengersRaw.map((p, idx) => ({
        name: String(p.name || p.fullName || `Passenger ${idx + 1}`).trim(),
        age: Math.min(125, Math.max(0, Number(p.age) || 30)),
        gender: p.gender === 'Female' || p.gender === 'F' ? 'F' : (p.gender === 'Other' || p.gender === 'O' ? 'O' : 'M'),
        berth_choice: p.berth || p.berth_choice || p.preferences || 'NO_PREF',
        seat_allocated: p.seat || p.seat_allocated || (isWL ? `WL ${idx + 1}` : `${coachPrefix}-${14 + idx}`),
        status: isWL ? 'WL' : 'CNF',
      }));

      const rawTrainNumber = String(body.trainNumber || body.train_number || body.trainId || '12951').replace(/^T/i, '').trim() || '12951';
      const rawTrainId = String(body.trainId || body.train_id || `T${rawTrainNumber}`).trim();
      const trainName = String(body.trainName || body.train_name || `Express ${rawTrainNumber}`).trim();
      const sourceRaw = String(body.sourceStation || body.source_station || body.source || 'NDLS - New Delhi').trim();
      const destRaw = String(body.destStation || body.dest_station || body.destination || 'BCT - Mumbai Central').trim();
      const sourceCode = extractStationCode(sourceRaw, 'NDLS');
      const destCode = extractStationCode(destRaw, 'BCT');
      const sourceName = extractStationName(sourceRaw, sourceCode);
      const destName = extractStationName(destRaw, destCode);
      const departureTime = String(body.departureTime || body.departure_time || '06:00').trim();
      const arrivalTime = String(body.arrivalTime || body.arrival_time || '18:00').trim();

      const singleFare = Number(body.fare) || 650;
      const totalFare = Number(body.totalFare || body.total_fare) || Math.round(singleFare * passengers.length);
      const contactMobile = String(body.contactMobile || body.mobile || '9876543210').trim();
      const contactEmail = String(body.contactEmail || body.email || user?.email || 'traveler@railsecurix.com').trim();
      const nowIso = new Date().toISOString();

      let persistedBookingId = fallbackBookingId;

      if (supabase) {
        try {
          const dbUserId = await resolveSupabaseUserId(
            supabase,
            user || { username: 'testuser', fullName: 'Test User', email: contactEmail, role: 'user' }
          );
          const resolvedTrainId = await ensureTrainInSupabase(supabase, {
            trainId: rawTrainId,
            trainNumber: rawTrainNumber,
            trainName,
            sourceCode,
            destCode,
            sourceName,
            destName,
            sourceStation: sourceRaw,
            destStation: destRaw,
            departureTime,
            arrivalTime,
            baseFare: singleFare,
          });

          if (dbUserId) {
            const { data: insertedBooking, error: bErr } = await supabase
              .from('bookings')
              .insert({
                pnr,
                user_id: dbUserId,
                booking_ref: bookingRef,
                train_id: resolvedTrainId,
                train_number: rawTrainNumber,
                train_name: trainName,
                source_station: sourceRaw,
                dest_station: destRaw,
                departure_time: departureTime,
                arrival_time: arrivalTime,
                travel_class: travelClass,
                travel_date: travelDate,
                quota: normQuota,
                total_fare: totalFare,
                status: dbStatus,
                contact_mobile: contactMobile,
                contact_email: contactEmail,
                payment_verified_at: nowIso,
              })
              .select('id')
              .single();

            if (!bErr && insertedBooking?.id) {
              persistedBookingId = insertedBooking.id;
              await supabase.from('passengers').insert(
                passengers.map((p) => ({
                  booking_id: persistedBookingId,
                  name: p.name,
                  age: p.age,
                  gender: p.gender,
                  berth_choice: p.berth_choice,
                  seat_allocated: p.seat_allocated,
                  status: p.status,
                }))
              );
            } else if (bErr) {
              console.warn('[Bookings Insert Warning]', bErr.message);
            }
          }
        } catch (dbErr) {
          console.warn('[Bookings Supabase Persist Warning]', dbErr?.message || dbErr);
        }
      }

      // Always record in warm memory fallback as well
      const memRecord = {
        id: persistedBookingId,
        pnr,
        booking_ref: bookingRef,
        user_id: user?.id || 1,
        username: user?.username || 'guest',
        full_name: user?.fullName || passengers[0]?.name || 'Traveler',
        user_email: user?.email || contactEmail,
        train_id: rawTrainId,
        train_number: rawTrainNumber,
        train_name: trainName,
        source_station: sourceRaw,
        dest_station: destRaw,
        departure_time: departureTime,
        arrival_time: arrivalTime,
        travel_class: travelClass,
        travel_date: travelDate,
        quota: normQuota,
        total_fare: totalFare,
        status: dbStatus,
        contact_mobile: contactMobile,
        contact_email: contactEmail,
        created_at: nowIso,
        passengers,
        passenger_count: passengers.length,
      };
      g.__rs_bookings.unshift(memRecord);
      g.__rs_bookings = g.__rs_bookings.slice(0, 100);

      return res.status(200).json({
        success: true,
        pnr,
        bookingId: persistedBookingId,
        bookingRef,
        totalFare,
        coach: coachPrefix,
        status: isWL ? 'WL (Waiting List)' : 'CNF (Confirmed)',
        chartStatus: isWL ? 'Chart Not Prepared' : 'Chart Prepared',
        passengers,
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
        amount,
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
      const sessionToken = extractSessionToken(req);
      const user = sessionToken ? await resolveUserFromSession(sessionToken) : null;
      if (!user) {
        return res.status(200).json([]);
      }

      let dbResults = [];
      if (supabase) {
        try {
          const dbUserId = await resolveSupabaseUserId(supabase, user);
          if (dbUserId) {
            const { data, error } = await supabase
              .from('bookings')
              .select('*, passengers(*)')
              .eq('user_id', dbUserId)
              .order('created_at', { ascending: false })
              .limit(50);
            if (!error && Array.isArray(data)) {
              dbResults = data;
            }
          }
        } catch {}
      }

      const seenPnrs = new Set(dbResults.map((b) => b.pnr));
      const memMatches = (g.__rs_bookings || []).filter(
        (b) =>
          !seenPnrs.has(b.pnr) &&
          String(b.username || '').toLowerCase() === String(user.username || '').toLowerCase()
      );

      return res.status(200).json([...dbResults, ...memMatches]);
    }

    // ------------------------------------------------------------------------
    // GET /api/bookings/pnr/:pnr
    // ------------------------------------------------------------------------
    if (action === 'pnr' || req.url.includes('/bookings/pnr')) {
      const pnr = String(req.query?.pnr || (req.url ? req.url.split('?')[0].split('/').filter(Boolean).pop() : '')).trim();
      let found = null;

      if (supabase && pnr) {
        try {
          const { data } = await supabase
            .from('bookings')
            .select('*, passengers(*)')
            .eq('pnr', pnr)
            .maybeSingle();
          if (data) found = data;
        } catch {}
      }
      if (!found && pnr) {
        found = (g.__rs_bookings || []).find((b) => b.pnr === pnr) || null;
      }

      if (found) {
        const pax = Array.isArray(found.passengers) ? found.passengers : [];
        const isWl = String(found.status || '').toUpperCase().includes('WAIT') || String(found.status || '').toUpperCase().includes('WL');
        return res.status(200).json({
          pnr: found.pnr,
          trainNumber: found.train_number,
          trainName: `${found.train_name} (#${found.train_number})`,
          source: found.source_station,
          destination: found.dest_station,
          route: `${found.source_station} → ${found.dest_station}`,
          departureTime: found.departure_time,
          arrivalTime: found.arrival_time,
          travelDate: found.travel_date,
          travelClass: found.travel_class,
          quota: found.quota,
          totalFare: found.total_fare,
          status: isWl ? 'WL (Waiting List)' : 'CNF (Confirmed)',
          coach: isWl ? 'Not Assigned (WL)' : found.travel_class,
          berth: pax[0]?.seat_allocated || 'CNF',
          chartStatus: isWl ? 'Chart Not Prepared' : 'Chart Prepared',
          passengers: pax,
          bookingRef: found.booking_ref,
          createdAt: found.created_at,
        });
      }

      return res.status(404).json({ success: false, error: `PNR ${pnr} not found in database.` });
    }

    return res.status(404).json({ success: false, error: `Booking endpoint '${action}' not found.` });
  } catch (err) {
    console.error('Bookings error:', err);
    return res.status(500).json({ success: false, error: 'Internal booking server error.' });
  }
}
