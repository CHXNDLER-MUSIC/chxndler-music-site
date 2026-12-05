-- The outreach directory reads last_contacted_at from the shared worklist.
-- Keep this repair safe for databases where the unified directory migration
-- has already added the column.
alter table public.outreach_records
  add column if not exists last_contacted_at timestamptz;

update public.outreach_records
set last_contacted_at = sent_at::timestamptz
where last_contacted_at is null
  and sent_at is not null;
