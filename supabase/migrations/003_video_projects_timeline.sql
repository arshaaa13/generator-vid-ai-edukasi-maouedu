-- ============================================================================
-- MaouEdu AI Studio — Sprint 4: Video Projects & Multi-Track Timeline Persistence
-- Idempotent migration: safe to run repeatedly in Supabase SQL Editor.
-- Additive ONLY: does NOT alter, truncate, or drop any existing table or data.
-- Security: Strict RLS + Force RLS + Server-Side `service_role` access only.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. VIDEO PROJECTS TABLE (Full Sprint 1–4 Script, Timeline, Presenter, Audio,
--    Subtitle, Camera, Transition, Export & Revision Metadata Persistence)
-- ----------------------------------------------------------------------------
create table if not exists public.video_projects (
  id uuid primary key default gen_random_uuid(),
  client_project_id text unique,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  topic text not null default '',
  status text not null default 'draft' check (
    status in ('draft', 'ready', 'exported', 'archived')
  ),
  render_mode text not null default 'anime_mappa' check (
    render_mode in ('anime_mappa', 'classic_3d')
  ),
  presenter_mode text not null default 'with_presenter' check (
    presenter_mode in ('with_presenter', 'without_presenter', 'per_scene')
  ),
  aspect_ratio text not null default '9:16' check (
    aspect_ratio in ('9:16', '1:1', '16:9')
  ),
  export_quality text not null default '720x1280',
  scene_count integer not null default 0 check (scene_count >= 0),
  total_duration_sec numeric(8, 2) not null default 0 check (total_duration_sec >= 0),
  revision integer not null default 1 check (revision >= 1),
  script_json jsonb not null default '{}'::jsonb,
  presenter_config jsonb not null default '{}'::jsonb,
  timeline_config jsonb not null default '{}'::jsonb,
  voice_config jsonb not null default '{}'::jsonb,
  export_config jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Defensive additive column guards in case an earlier draft table existed
alter table if exists public.video_projects
  add column if not exists client_project_id text;
alter table if exists public.video_projects
  add column if not exists revision integer not null default 1;
alter table if exists public.video_projects
  add column if not exists presenter_config jsonb not null default '{}'::jsonb;
alter table if exists public.video_projects
  add column if not exists timeline_config jsonb not null default '{}'::jsonb;
alter table if exists public.video_projects
  add column if not exists voice_config jsonb not null default '{}'::jsonb;
alter table if exists public.video_projects
  add column if not exists export_config jsonb not null default '{}'::jsonb;
alter table if exists public.video_projects
  add column if not exists metadata jsonb not null default '{}'::jsonb;
alter table if exists public.video_projects
  add column if not exists is_archived boolean not null default false;

-- ----------------------------------------------------------------------------
-- 2. INDEXES (Optimized for Active Project List, Filtering & Client-ID Sync)
-- ----------------------------------------------------------------------------
create unique index if not exists video_projects_client_id_uidx
  on public.video_projects (client_project_id)
  where client_project_id is not null;

create index if not exists video_projects_active_updated_idx
  on public.video_projects (updated_at desc)
  where is_archived = false;

create index if not exists video_projects_status_updated_idx
  on public.video_projects (status, updated_at desc);

create index if not exists video_projects_render_mode_idx
  on public.video_projects (render_mode, updated_at desc);

-- ----------------------------------------------------------------------------
-- 3. AUTOMATIC `updated_at` TRIGGER (Immutable search_path = '' per Postgres Best Practices)
-- ----------------------------------------------------------------------------
create or replace function public.set_video_projects_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_video_projects_updated_at on public.video_projects;
create trigger trg_video_projects_updated_at
  before update on public.video_projects
  for each row
  execute function public.set_video_projects_updated_at();

-- ----------------------------------------------------------------------------
-- 4. STRICT ROW LEVEL SECURITY & LEAST-PRIVILEGE GRANTS
--    Public browser roles (`anon`, `authenticated`) have ZERO direct access.
--    All reads/writes pass strictly through authenticated server API routes
--    using `SUPABASE_SECRET_KEY` (`service_role`) + `verifyAccessPin()`.
-- ----------------------------------------------------------------------------
alter table public.video_projects enable row level security;
alter table public.video_projects force row level security;

revoke all on table public.video_projects from anon, authenticated, public;

grant usage on schema public to service_role;
grant select, insert, update, delete on table public.video_projects to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'video_projects'
      and policyname = 'video_projects_service_role_all'
  ) then
    create policy video_projects_service_role_all
      on public.video_projects
      for all
      to service_role
      using (true)
      with check (true);
  end if;
end $$;
