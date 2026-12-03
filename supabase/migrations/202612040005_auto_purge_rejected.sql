-- Migration 0005: Auto-purge tracking for off-topic / rejected submissions

alter table public.incidents
  add column if not exists auto_delete_at timestamptz,
  add column if not exists rejection_reason text;

create index if not exists idx_incidents_auto_delete
  on public.incidents (auto_delete_at)
  where auto_delete_at is not null and status = 'REJECTED';
