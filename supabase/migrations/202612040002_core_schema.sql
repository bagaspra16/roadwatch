-- Migration 0002: Core ROADWATCH Relational & Spatial Schema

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
