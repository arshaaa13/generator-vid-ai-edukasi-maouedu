-- ============================================================================
-- MaouEdu AI Studio — Auto-Connected External GPU Worker & Weekly Quota Registry
-- Stores the active Kaggle/Colab Cloudflare Tunnel URL, GPU/LoRA inventory,
-- session uptime, and calibrated weekly quota usage across Vercel cold starts.
-- ============================================================================

create table if not exists public.gpu_worker_registry (
  worker_id text primary key,
  tunnel_url text not null default '',
  platform text not null default 'kaggle',
  gpu_name text not null default '',
  gpu_count integer not null default 1,
  vram_total_gb double precision not null default 0,
  vram_free_gb double precision not null default 0,
  session_started_at timestamptz,
  last_heartbeat_at timestamptz,
  last_tick_at timestamptz,
  session_max_hours double precision not null default 12,
  weekly_limit_hours double precision not null default 30,
  weekly_used_seconds double precision not null default 0,
  week_reset_at timestamptz not null default (now() + interval '7 days'),
  available_checkpoints jsonb not null default '[]'::jsonb,
  available_loras jsonb not null default '[]'::jsonb,
  available_motion_loras jsonb not null default '[]'::jsonb,
  available_inputs jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.gpu_worker_registry enable row level security;
revoke all on table public.gpu_worker_registry from anon, authenticated;
