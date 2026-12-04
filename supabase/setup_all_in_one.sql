-- Migration 0001: Extensions and Domain Enum Types for MataJalan
-- Enables PostGIS for spatial queries and pgcrypto for UUID/hash utilities.

create extension if not exists postgis;
create extension if not exists pgcrypto;
set search_path to public, extensions;

do $$ begin
  create type public.damage_category as enum (
    'POTHOLE',
    'ALLIGATOR_CRACKING',
    'LONGITUDINAL_CRACK',
    'TRANSVERSE_CRACK',
    'RUTTING',
    'SURFACE_DETERIORATION',
    'FLOODING',
    'ROAD_COLLAPSE',
    'OTHER',
    'UNVERIFIABLE'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.severity_level as enum (
    'LOW',
    'MEDIUM',
    'HIGH',
    'CRITICAL'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.incident_status as enum (
    'SUBMITTED',
    'PROCESSING',
    'PENDING_AI_REVIEW',
    'PUBLISHED',
    'READY_FOR_SUBMISSION',
    'SUBMITTED_TO_AUTHORITY',
    'UNDER_REVIEW',
    'IN_PROGRESS',
    'REPAIR_CLAIMED',
    'VERIFICATION_PENDING',
    'MONITORING_30_60_90',
    'VERIFIED_RESOLVED',
    'NEEDS_MORE_EVIDENCE',
    'PARTIALLY_REPAIRED',
    'RECURRENCE',
    'DUPLICATE',
    'REJECTED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.incident_visibility as enum (
    'PUBLIC',
    'HIDDEN',
    'FLAGGED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.evidence_stage as enum (
    'INITIAL',
    'ADDITIONAL',
    'SUBMISSION_PROOF',
    'REPAIR_CLAIM',
    'CHECKPOINT_30',
    'CHECKPOINT_60',
    'CHECKPOINT_90'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.actor_type as enum (
    'SYSTEM',
    'ANONYMOUS_REPORTER',
    'COMMUNITY',
    'ADMIN'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.confirmation_type as enum (
    'STILL_DAMAGED',
    'APPEARS_REPAIRED',
    'WORSENING',
    'FLAG_INACCURATE',
    'FLAG_DUPLICATE'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.official_submission_status as enum (
    'PREPARED',
    'SUBMITTED_BY_USER',
    'EVIDENCE_RECEIVED',
    'AUTHORITY_RESPONDED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.verification_outcome as enum (
    'REPAIRED',
    'PARTIALLY_REPAIRED',
    'STILL_DAMAGED',
    'RECURRENCE',
    'UNVERIFIABLE'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.human_review_decision as enum (
    'PENDING',
    'ACCEPTED',
    'OVERRIDDEN',
    'MORE_PHOTOS_REQUESTED',
    'REJECTED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.checkpoint_status as enum (
    'SCHEDULED',
    'DUE',
    'INSPECTED_GOOD',
    'RECURRENCE_DETECTED',
    'INSUFFICIENT_EVIDENCE',
    'MISSED'
  );
exception when duplicate_object then null; end $$;
-- Migration 0002: Core MataJalan Relational & Spatial Schema

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  incident_number text not null unique,
  latitude double precision not null check (latitude >= -90 and latitude <= 90),
  longitude double precision not null check (longitude >= -180 and longitude <= 180),
  location geography(Point, 4326) generated always as (
    st_setsrid(st_makepoint(longitude, latitude), 4326)::geography
  ) stored,
  location_description text,
  road_name text,
  municipality text,
  damage_type public.damage_category not null default 'OTHER',
  reporter_damage_type public.damage_category,
  severity public.severity_level not null default 'MEDIUM',
  status public.incident_status not null default 'SUBMITTED',
  visibility public.incident_visibility not null default 'PUBLIC',
  description text,
  ai_processing_status text not null default 'PENDING' check (
    ai_processing_status in ('PENDING', 'COMPLETED', 'FAILED', 'SKIPPED_NO_CONFIG')
  ),
  merged_into_incident_id uuid references public.incidents(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_incidents_location_gist on public.incidents using gist (location);
create index if not exists idx_incidents_status on public.incidents (status);
create index if not exists idx_incidents_severity on public.incidents (severity);
create index if not exists idx_incidents_damage_type on public.incidents (damage_type);
create index if not exists idx_incidents_visibility_created on public.incidents (visibility, created_at desc);

create table if not exists public.incident_media (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  storage_path text not null,
  media_type text not null default 'IMAGE',
  mime_type text not null,
  file_size_bytes integer not null check (file_size_bytes > 0 and file_size_bytes <= 10485760),
  sha256_hash text not null,
  evidence_stage public.evidence_stage not null default 'INITIAL',
  uploaded_by_type public.actor_type not null default 'ANONYMOUS_REPORTER',
  caption text,
  uploaded_at timestamptz not null default now()
);

create index if not exists idx_incident_media_incident on public.incident_media (incident_id, uploaded_at asc);

create table if not exists public.anonymous_report_access (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null unique references public.incidents(id) on delete cascade,
  token_hash text not null,
  token_hint text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_accessed_at timestamptz
);

create table if not exists public.ai_assessments (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  assessment_kind text not null check (assessment_kind in ('INITIAL_DAMAGE', 'REPAIR_COMPARISON')),
  media_id uuid references public.incident_media(id) on delete set null,
  baseline_media_id uuid references public.incident_media(id) on delete set null,
  provider text not null default 'groq',
  model_identifier text not null,
  processing_status text not null check (processing_status in ('COMPLETED', 'FAILED', 'PENDING')),
  damage_detected boolean,
  damage_type public.damage_category,
  severity public.severity_level,
  road_surface text,
  safety_risk text,
  evidence_quality text,
  confidence numeric(4, 3) check (confidence >= 0 and confidence <= 1),
  observations jsonb not null default '[]'::jsonb,
  limitations jsonb not null default '[]'::jsonb,
  needs_human_review boolean not null default true,
  recommended_action text,
  verification_outcome public.verification_outcome,
  raw_response jsonb,
  error_code text,
  error_message text,
  assessed_at timestamptz not null default now(),
  overridden_by uuid,
  override_reason text,
  overridden_at timestamptz
);

create index if not exists idx_ai_assessments_incident on public.ai_assessments (incident_id, assessed_at desc);

create table if not exists public.community_confirmations (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  confirmation_type public.confirmation_type not null,
  note text,
  media_id uuid references public.incident_media(id) on delete set null,
  fingerprint_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_community_confirmations_incident on public.community_confirmations (incident_id, created_at desc);
create index if not exists idx_community_confirmations_throttle on public.community_confirmations (incident_id, fingerprint_hash, created_at desc);

create table if not exists public.official_submissions (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  channel text not null default 'SP4N_LAPOR',
  submission_status public.official_submission_status not null default 'PREPARED',
  recommended_authority text not null,
  authority_uncertainty_note text not null,
  complaint_package jsonb not null,
  external_ticket_number text,
  submitted_at timestamptz,
  submission_evidence_media_id uuid references public.incident_media(id) on delete set null,
  authority_response_note text,
  authority_responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_official_submissions_incident on public.official_submissions (incident_id, created_at desc);

create table if not exists public.repair_verifications (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  before_media_id uuid not null references public.incident_media(id) on delete restrict,
  after_media_id uuid not null references public.incident_media(id) on delete restrict,
  ai_assessment_id uuid references public.ai_assessments(id) on delete set null,
  ai_recommended_outcome public.verification_outcome not null default 'UNVERIFIABLE',
  ai_confidence numeric(4, 3),
  human_decision public.human_review_decision not null default 'PENDING',
  final_outcome public.verification_outcome,
  override_reason text,
  reviewer_id uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_repair_verifications_incident on public.repair_verifications (incident_id, created_at desc);

create table if not exists public.repair_monitoring (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  verification_id uuid references public.repair_verifications(id) on delete set null,
  monitoring_started_at timestamptz not null,
  checkpoint_day integer not null check (checkpoint_day in (30, 60, 90)),
  due_at timestamptz not null,
  checkpoint_status public.checkpoint_status not null default 'SCHEDULED',
  inspection_media_id uuid references public.incident_media(id) on delete set null,
  ai_assessment_id uuid references public.ai_assessments(id) on delete set null,
  notes text,
  inspected_at timestamptz,
  created_at timestamptz not null default now(),
  unique (incident_id, checkpoint_day, monitoring_started_at)
);

create index if not exists idx_repair_monitoring_incident on public.repair_monitoring (incident_id, checkpoint_day asc);

create table if not exists public.status_history (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  from_status public.incident_status,
  to_status public.incident_status not null,
  changed_by_type public.actor_type not null,
  changed_by_id uuid,
  reason text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_status_history_incident on public.status_history (incident_id, created_at asc);

create table if not exists public.duplicate_suggestions (
  id uuid primary key default gen_random_uuid(),
  source_incident_id uuid not null references public.incidents(id) on delete cascade,
  candidate_incident_id uuid not null references public.incidents(id) on delete cascade,
  distance_meters double precision not null,
  similarity_score numeric(4, 3) not null,
  resolution_status text not null default 'PENDING' check (
    resolution_status in ('PENDING', 'CONFIRMED_DUPLICATE', 'DISMISSED')
  ),
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (source_incident_id <> candidate_incident_id)
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'ADMIN' check (role in ('ADMIN', 'MODERATOR')),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_type public.actor_type not null,
  actor_id uuid,
  action text not null,
  target_type text not null,
  target_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  ip_hash text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created on public.audit_logs (created_at desc);

-- Updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_incidents_updated_at on public.incidents;
create trigger trg_incidents_updated_at
  before update on public.incidents
  for each row execute function public.set_updated_at();

drop trigger if exists trg_official_submissions_updated_at on public.official_submissions;
create trigger trg_official_submissions_updated_at
  before update on public.official_submissions
  for each row execute function public.set_updated_at();
-- Migration 0003: Row Level Security (RLS) & PostGIS Spatial RPCs
-- Defense-in-depth:
-- 1. Never grant anonymous users unrestricted SELECT/UPDATE/DELETE.
-- 2. Private access tokens, audit logs, and admin records are completely denied to anon/authenticated.
-- 3. All writes pass through server-side Next.js API routes using service_role after validation.

alter table public.incidents enable row level security;
alter table public.incident_media enable row level security;
alter table public.anonymous_report_access enable row level security;
alter table public.ai_assessments enable row level security;
alter table public.community_confirmations enable row level security;
alter table public.official_submissions enable row level security;
alter table public.repair_verifications enable row level security;
alter table public.repair_monitoring enable row level security;
alter table public.status_history enable row level security;
alter table public.duplicate_suggestions enable row level security;
alter table public.admin_users enable row level security;
alter table public.audit_logs enable row level security;

-- Helper function: is current Supabase Auth user an authorized admin?
create or replace function public.is_roadwatch_admin()
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from public.admin_users au
    where au.user_id = auth.uid()
  );
$$;

-- Public read policies (strictly visibility = 'PUBLIC')
create policy "Public can view published incidents"
  on public.incidents for select
  using (visibility = 'PUBLIC');

create policy "Public can view media of public incidents"
  on public.incident_media for select
  using (
    exists (
      select 1 from public.incidents i
      where i.id = incident_media.incident_id and i.visibility = 'PUBLIC'
    )
  );

create policy "Public can view non-raw AI assessments of public incidents"
  on public.ai_assessments for select
  using (
    exists (
      select 1 from public.incidents i
      where i.id = ai_assessments.incident_id and i.visibility = 'PUBLIC'
    )
  );

create policy "Public can view community confirmations of public incidents"
  on public.community_confirmations for select
  using (
    exists (
      select 1 from public.incidents i
      where i.id = community_confirmations.incident_id and i.visibility = 'PUBLIC'
    )
  );

create policy "Public can view official submissions of public incidents"
  on public.official_submissions for select
  using (
    exists (
      select 1 from public.incidents i
      where i.id = official_submissions.incident_id and i.visibility = 'PUBLIC'
    )
  );

create policy "Public can view repair verifications of public incidents"
  on public.repair_verifications for select
  using (
    exists (
      select 1 from public.incidents i
      where i.id = repair_verifications.incident_id and i.visibility = 'PUBLIC'
    )
  );

create policy "Public can view repair monitoring of public incidents"
  on public.repair_monitoring for select
  using (
    exists (
      select 1 from public.incidents i
      where i.id = repair_monitoring.incident_id and i.visibility = 'PUBLIC'
    )
  );

create policy "Public can view status history of public incidents"
  on public.status_history for select
  using (
    exists (
      select 1 from public.incidents i
      where i.id = status_history.incident_id and i.visibility = 'PUBLIC'
    )
  );

-- Explicit Admin read/write policies for authenticated admins
create policy "Admins can view all incidents"
  on public.incidents for select
  using (public.is_roadwatch_admin());

create policy "Admins can update incidents"
  on public.incidents for update
  using (public.is_roadwatch_admin())
  with check (public.is_roadwatch_admin());

create policy "Admins can manage duplicate suggestions"
  on public.duplicate_suggestions for all
  using (public.is_roadwatch_admin())
  with check (public.is_roadwatch_admin());

create policy "Admins can view audit logs"
  on public.audit_logs for select
  using (public.is_roadwatch_admin());

create policy "Admins can view own admin profile"
  on public.admin_users for select
  using (user_id = auth.uid());

-- Explicitly NO policies on anonymous_report_access for anon/authenticated:
-- Direct PostgREST/anon access to token hashes is completely blocked.

-- PostGIS RPC: Find nearby incidents within radius_meters
create or replace function public.find_nearby_incidents(
  p_lat double precision,
  p_lng double precision,
  p_radius_meters double precision default 75,
  p_exclude_id uuid default null,
  p_limit integer default 10
)
returns table (
  id uuid,
  incident_number text,
  latitude double precision,
  longitude double precision,
  damage_type public.damage_category,
  severity public.severity_level,
  status public.incident_status,
  description text,
  location_description text,
  created_at timestamptz,
  distance_meters double precision
)
language sql stable security definer set search_path = public, extensions as $$
  select
    i.id,
    i.incident_number,
    i.latitude,
    i.longitude,
    i.damage_type,
    i.severity,
    i.status,
    i.description,
    i.location_description,
    i.created_at,
    st_distance(
      i.location,
      st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography
    ) as distance_meters
  from public.incidents i
  where i.visibility = 'PUBLIC'
    and i.status not in ('REJECTED', 'DUPLICATE')
    and (p_exclude_id is null or i.id <> p_exclude_id)
    and st_dwithin(
      i.location,
      st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
      p_radius_meters
    )
  order by distance_meters asc, i.created_at desc
  limit p_limit;
$$;

-- PostGIS RPC: Bounding-box paginated spatial query for the public map
create or replace function public.query_public_incidents_bbox(
  p_min_lng double precision,
  p_min_lat double precision,
  p_max_lng double precision,
  p_max_lat double precision,
  p_severity public.severity_level default null,
  p_damage_type public.damage_category default null,
  p_status public.incident_status default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (
  id uuid,
  incident_number text,
  latitude double precision,
  longitude double precision,
  location_description text,
  road_name text,
  municipality text,
  damage_type public.damage_category,
  severity public.severity_level,
  status public.incident_status,
  description text,
  ai_processing_status text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql stable security definer set search_path = public, extensions as $$
  select
    i.id,
    i.incident_number,
    i.latitude,
    i.longitude,
    i.location_description,
    i.road_name,
    i.municipality,
    i.damage_type,
    i.severity,
    i.status,
    i.description,
    i.ai_processing_status,
    i.created_at,
    i.updated_at
  from public.incidents i
  where i.visibility = 'PUBLIC'
    and i.longitude between p_min_lng and p_max_lng
    and i.latitude between p_min_lat and p_max_lat
    and (p_severity is null or i.severity = p_severity)
    and (p_damage_type is null or i.damage_type = p_damage_type)
    and (p_status is null or i.status = p_status)
  order by i.created_at desc
  limit least(greatest(p_limit, 1), 250)
  offset greatest(p_offset, 0);
$$;
-- Migration 0004: Supabase Storage Bucket & Policies for Incident Evidence
-- Bucket stays private/controlled; signed or server-proxied URLs prevent unvalidated leaks
-- and enforce 10MB max image uploads.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'incident-evidence',
  'incident-evidence',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Only service_role (server-side API routes / Edge Functions) or verified admins can read/write directly.
-- Anonymous uploads are validated, hashed, and streamed server-side to prevent unrestricted bucket abuse.
create policy "Admins can read incident evidence objects"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'incident-evidence' and public.is_roadwatch_admin());
-- Migration 0005: Auto-purge tracking for off-topic / rejected submissions

alter table public.incidents
  add column if not exists auto_delete_at timestamptz,
  add column if not exists rejection_reason text;

create index if not exists idx_incidents_auto_delete
  on public.incidents (auto_delete_at)
  where auto_delete_at is not null and status = 'REJECTED';

-- Migration 0006: Grant PostgREST API Roles Access to MataJalan Objects
--
-- Supabase's default privileges are not guaranteed when migrations are applied
-- manually. Without these grants PostgREST returns "permission denied for
-- table ..." even though the tables exist.

grant usage on schema public to anon, authenticated, service_role;

-- Server-side API routes use the service role for all reads and writes.
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;

-- Public clients are read-only; RLS policies decide which rows are visible.
grant select on all tables in schema public to anon, authenticated;
grant execute on all routines in schema public to anon, authenticated;

-- Apply the same privileges to objects created by future migrations.
alter default privileges in schema public
  grant all privileges on tables to service_role;
alter default privileges in schema public
  grant all privileges on sequences to service_role;
alter default privileges in schema public
  grant all privileges on routines to service_role;
alter default privileges in schema public
  grant select on tables to anon, authenticated;
alter default privileges in schema public
  grant execute on routines to anon, authenticated;
