-- RailSecurix Supabase Migration: Phase 3 Detection System & Account Bans
-- Run this SQL once in Supabase Dashboard -> SQL Editor (idempotent / safe to re-run)

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS banned_reason TEXT DEFAULT '';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS detection_score INTEGER DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS banned_by TEXT DEFAULT '';

ALTER TABLE public.active_sessions ADD COLUMN IF NOT EXISTS click_count INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    updated_by TEXT DEFAULT 'system'
);

INSERT INTO public.system_settings (key, value, updated_by)
VALUES ('bot_detection_enabled', '1', 'system')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.detection_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NULL,
    username TEXT,
    session_token TEXT,
    risk_score INTEGER DEFAULT 0,
    verdict TEXT NOT NULL,
    reason TEXT,
    evidence_json JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_detection_logs_created ON public.detection_logs (created_at DESC);
