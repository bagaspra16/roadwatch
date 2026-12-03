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
