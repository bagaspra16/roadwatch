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
