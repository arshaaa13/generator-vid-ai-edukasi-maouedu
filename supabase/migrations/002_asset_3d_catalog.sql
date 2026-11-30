-- ============================================================================
-- MaouEdu AI Studio — Phase 2A: 3D Asset Catalog (.glb) & Kaggle Job Queue
-- Compatible with Supabase Postgres + Row Level Security + Public Storage Bucket
-- Idempotent: safe to re-run in Supabase SQL Editor.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. ASSET 3D CATALOG (Verified .glb / Draco models ready for Maou3DStage)
-- ----------------------------------------------------------------------------
create table if not exists public.asset_3d_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null default 'prop',
  tags text[] not null default '{}'::text[],
  glb_url text not null,
  target_size numeric not null default 1.6 check (target_size > 0),
  default_motion text not null default 'idle_float',
  poly_count integer check (poly_count is null or poly_count >= 0),
  source_quality text not null default 'studio_kaggle',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Partial index for fast active catalog reads by category
create index if not exists asset_3d_catalog_active_cat_idx
  on public.asset_3d_catalog (category, created_at desc)
  where is_active = true;

-- GIN index for fast keyword/tag matching
create index if not exists asset_3d_catalog_tags_gin_idx
  on public.asset_3d_catalog using gin (tags);

-- ----------------------------------------------------------------------------
-- 2. ASSET 3D JOBS (Auto-Queued Missing 3D Objects for Kaggle GPU Worker)
-- ----------------------------------------------------------------------------
create table if not exists public.asset_3d_jobs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  object_name text not null,
  visual_prompt text not null,
  style_guide text not null default 'stylized 3D diorama asset, clean studio PBR material, grounded base, isolated single object',
  category text not null default 'prop',
  status text not null default 'pending' check (
    status in ('pending', 'processing', 'completed', 'failed', 'cancelled')
  ),
  priority integer not null default 5 check (priority between 1 and 10),
  requested_from text not null default 'script_generator',
  glb_url text,
  error_log text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Partial index for Kaggle worker polling highest-priority pending jobs first
create index if not exists asset_3d_jobs_pending_prio_idx
  on public.asset_3d_jobs (priority desc, created_at asc)
  where status = 'pending';

create index if not exists asset_3d_jobs_status_updated_idx
  on public.asset_3d_jobs (status, updated_at desc);

-- ----------------------------------------------------------------------------
-- 3. ADD target_mode COLUMN TO scene_evaluations & learned_mistakes (2D vs 3D)
-- ----------------------------------------------------------------------------
alter table if exists public.scene_evaluations
  add column if not exists target_mode text not null default 'anime_mappa';

alter table if exists public.learned_mistakes
  add column if not exists target_mode text not null default 'anime_mappa';

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'scene_evaluations'
  ) and not exists (
    select 1 from pg_constraint
    where conname = 'scene_evaluations_target_mode_check'
      and conrelid = 'public.scene_evaluations'::regclass
  ) then
    alter table public.scene_evaluations
      add constraint scene_evaluations_target_mode_check
      check (target_mode in ('anime_mappa', 'classic_3d'));
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'learned_mistakes'
  ) and not exists (
    select 1 from pg_constraint
    where conname = 'learned_mistakes_target_mode_check'
      and conrelid = 'public.learned_mistakes'::regclass
  ) then
    alter table public.learned_mistakes
      add constraint learned_mistakes_target_mode_check
      check (target_mode in ('anime_mappa', 'classic_3d'));
  end if;
end $$;

create index if not exists scene_evaluations_target_mode_idx
  on public.scene_evaluations (target_mode, created_at desc);

create index if not exists learned_mistakes_target_mode_idx
  on public.learned_mistakes (target_mode, severity desc, occurrences desc)
  where is_active = true;

-- Backfill existing 3D-tagged records cleanly if already present
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'learned_mistakes'
  ) then
    update public.learned_mistakes
    set target_mode = 'classic_3d'
    where target_mode = 'anime_mappa'
      and (
        symptom ~* '(\[3d\]|classic_3d|stage3d|diorama 3d|scene3d)'
        or bad_pattern ~* '(\[3d\]|classic_3d|stage3d|diorama 3d|scene3d)'
        or corrective_rule ~* '(\[3d\]|classic_3d|stage3d|diorama 3d|scene3d)'
      );
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'scene_evaluations'
  ) then
    update public.scene_evaluations
    set target_mode = 'classic_3d'
    where target_mode = 'anime_mappa'
      and (
        coalesce(motion_or_camera_config->>'targetMode', '') = 'classic_3d'
        or coalesce(motion_or_camera_config->>'renderMode', '') = 'classic_3d'
        or user_note ~* '(\[👑\s*3d\]|\[3d\])'
      );
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY & LEAST-PRIVILEGE GRANTS
-- ----------------------------------------------------------------------------
alter table public.asset_3d_catalog enable row level security;
alter table public.asset_3d_jobs enable row level security;

revoke all on table public.asset_3d_catalog from anon, authenticated;
revoke all on table public.asset_3d_jobs from anon, authenticated;

-- Public read-only access to active catalog rows (browser GLTFLoader / studio UI)
grant usage on schema public to anon, authenticated, service_role;
grant select on table public.asset_3d_catalog to anon, authenticated;

-- Full server-side DML exclusively for service_role (sb_secret_... / Vercel API / Kaggle Worker)
grant select, insert, update, delete on table public.asset_3d_catalog to service_role;
grant select, insert, update, delete on table public.asset_3d_jobs to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'asset_3d_catalog'
      and policyname = 'asset_3d_catalog_public_read_active'
  ) then
    create policy asset_3d_catalog_public_read_active
      on public.asset_3d_catalog
      for select
      to anon, authenticated
      using (is_active = true);
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 5. PUBLIC STORAGE BUCKET `assets-3d` FOR DRACO-COMPRESSED .GLB MODELS
-- ----------------------------------------------------------------------------
-- Catatan Dashboard (opsional bila tidak menjalankan via SQL Editor):
--   Storage -> New Bucket -> Name: "assets-3d" -> Public bucket: ON
--   Max file size: 25 MB, Allowed MIME: model/gltf-binary, application/octet-stream
-- URL publik hasil upload akan berbentuk:
--   https://<project-ref>.supabase.co/storage/v1/object/public/assets-3d/<slug>.glb

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'assets-3d',
  'assets-3d',
  true,
  26214400,
  array['model/gltf-binary', 'application/octet-stream']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS Policies: public read (for browser Three.js GLTFLoader) + service_role full upsert
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'assets_3d_public_read'
  ) then
    create policy assets_3d_public_read
      on storage.objects
      for select
      to public
      using (bucket_id = 'assets-3d');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'assets_3d_service_insert'
  ) then
    create policy assets_3d_service_insert
      on storage.objects
      for insert
      to service_role
      with check (bucket_id = 'assets-3d');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'assets_3d_service_update'
  ) then
    create policy assets_3d_service_update
      on storage.objects
      for update
      to service_role
      using (bucket_id = 'assets-3d')
      with check (bucket_id = 'assets-3d');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'assets_3d_service_delete'
  ) then
    create policy assets_3d_service_delete
      on storage.objects
      for delete
      to service_role
      using (bucket_id = 'assets-3d');
  end if;
end $$;
