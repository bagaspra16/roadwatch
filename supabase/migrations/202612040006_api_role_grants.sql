-- Migration 0006: Grant PostgREST API Roles Access to MataJalan Objects
--
-- Supabase's default privileges are not guaranteed when the earlier migrations
-- are applied manually or by a non-owner role. Without these grants PostgREST
-- returns "permission denied for table ..." even though the tables exist.
--
-- Row Level Security still applies to anon/authenticated; service_role bypasses
-- RLS by design and is only ever used from server-side code.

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
