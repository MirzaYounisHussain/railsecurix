import { getSupabaseClient, getSupabaseUrl, isSupabaseConfigured } from '../_supabase.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const url = getSupabaseUrl();
  const configured = isSupabaseConfigured();
  const supabase = getSupabaseClient();
  const source = (req.query?.source || 'manual').toString();
  const startTime = Date.now();

  try {
    // Execute a real lightweight PostgreSQL SELECT query so Supabase registers
    // genuine database activity and does not auto-pause on the 7-day free tier.
    if (configured && supabase) {
      const candidateTables = ['stations', 'trains', 'users'];
      let dbError = null;
      let queriedTable = null;
      let lastStatus = 0;

      for (const tbl of candidateTables) {
        const result = await supabase.from(tbl).select('id').limit(1);
        lastStatus = result.status || 0;
        if (!result.error) {
          dbError = null;
          queriedTable = tbl;
          break;
        }
        dbError = result.error;
      }

      const latencyMs = Date.now() - startTime;

      if (!dbError && queriedTable) {
        return res.status(200).json({
          success: true,
          configured: true,
          projectUrl: url,
          status: 'connected',
          dbQueryExecuted: true,
          queriedTable,
          source,
          latencyMs,
          timestamp: new Date().toISOString(),
          message: 'Supabase PostgreSQL database connection active and queried.',
        });
      }

      const restResp = await fetch(`${url}/rest/v1/`, {
        method: 'GET',
        signal: AbortSignal.timeout(8000),
      }).catch(() => null);

      const httpStatus = restResp ? restResp.status : lastStatus;
      const errText = dbError?.message || `HTTP ${httpStatus}`;
      const isPaused = httpStatus === 540 || /paused/i.test(errText);

      return res.status(isPaused ? 503 : 200).json({
        success: !isPaused && (httpStatus === 200 || httpStatus === 401),
        configured: true,
        projectUrl: url,
        status: isPaused ? 'paused' : 'db_error',
        dbQueryExecuted: false,
        httpStatus,
        source,
        latencyMs: Date.now() - startTime,
        timestamp: new Date().toISOString(),
        message: isPaused
          ? 'Supabase project appears paused. Restore it from the Supabase dashboard.'
          : `Supabase reachable (HTTP ${httpStatus}), query note: ${errText}`,
      });
    }

    // Fallback probe when API key is not configured in environment variables
    const resp = await fetch(`${url}/rest/v1/`, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
    });
    const latencyMs = Date.now() - startTime;

    if (resp.status === 401 || resp.status === 200) {
      return res.status(200).json({
        success: true,
        configured: false,
        projectUrl: url,
        status: 'awaiting_key',
        dbQueryExecuted: false,
        source,
        latencyMs,
        timestamp: new Date().toISOString(),
        message: 'Supabase project endpoint is online and reachable. Awaiting publishable key in environment variables.',
      });
    }

    return res.status(resp.status === 540 ? 503 : 200).json({
      success: false,
      configured: false,
      projectUrl: url,
      status: resp.status === 540 ? 'paused' : 'unexpected_status',
      dbQueryExecuted: false,
      source,
      latencyMs,
      timestamp: new Date().toISOString(),
      message: `Supabase endpoint responded with status ${resp.status}.`,
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      configured,
      projectUrl: url,
      status: 'unreachable',
      dbQueryExecuted: false,
      source,
      latencyMs: Date.now() - startTime,
      timestamp: new Date().toISOString(),
      message: `Network error connecting to Supabase: ${err.message}`,
    });
  }
}
