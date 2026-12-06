-- Extend the single playlists directory with researched characteristics and
-- submission requirements. Existing preference fields remain descriptive;
-- only confirmed_requirements can make a song ineligible during matching.
alter table public.playlists
  add column if not exists import_source_key text,
  add column if not exists subgenres text[] not null default '{}',
  add column if not exists reference_tracks text[] not null default '{}',
  add column if not exists lyrical_themes text[] not null default '{}',
  add column if not exists aesthetic_characteristics text[] not null default '{}',
  add column if not exists submission_platform text,
  add column if not exists submission_cost numeric(10,2),
  add column if not exists submission_currency text,
  add column if not exists submission_scope text not null default 'unknown',
  add column if not exists confirmed_requirements jsonb not null default '{}'::jsonb,
  add column if not exists date_researched date;

-- Source-owned fallback identities make curator imports repeatable even when
-- the research does not yet provide an email address.
alter table public.marketing_contacts add column if not exists import_source_key text;
create unique index if not exists marketing_contacts_import_source_key_unique
  on public.marketing_contacts(import_source_key) where import_source_key is not null and import_source_key <> '';

alter table public.playlists drop constraint if exists playlists_submission_scope_check;
alter table public.playlists add constraint playlists_submission_scope_check
  check (submission_scope in ('playlist','curator','network','unknown'));
alter table public.playlists drop constraint if exists playlists_submission_cost_check;
alter table public.playlists add constraint playlists_submission_cost_check
  check (submission_cost is null or submission_cost >= 0);
create unique index if not exists playlists_import_source_key_unique
  on public.playlists(import_source_key) where import_source_key is not null and import_source_key <> '';
create index if not exists playlists_subgenres_idx on public.playlists using gin(subgenres);
create index if not exists playlists_reference_tracks_idx on public.playlists using gin(reference_tracks);

comment on column public.playlists.confirmed_requirements is
  'Explicitly confirmed submission restrictions only. Example keys: release_statuses, release_date_from, release_date_to, explicit_lyrics_preferences, bpm_min, bpm_max, languages, vocal_preferences, song_types, musical_keys.';
comment on column public.playlists.import_source_key is
  'Stable source-owned fallback identity for repeatable imports when platform ID and playlist URL are not yet known.';

-- Preserve existing status labels for legacy outreach while allowing the
-- simpler song-specific playlist lifecycle.
alter table public.outreach_records drop constraint if exists outreach_records_status_check;
alter table public.outreach_records add constraint outreach_records_status_check
  check (status is null or status in ('Not Contacted','Draft','Submitted','Responded','Placed','Declined',
    'Suggested','Sent','Replied','Accepted','Planned','Contacted','In Discussion','In Conversation',
    'Completed','Closed','Interested','Won','Not interested','Follow-up','Draft Ready',
    'Researching','Ready to Pitch','Passed','Licensed'));

-- A network-wide submission is one song submission associated with several
-- directory playlists. Individual playlist submissions continue using the
-- playlist_id directly on outreach_records.
create table if not exists public.outreach_record_playlist_targets (
  outreach_record_id uuid not null references public.outreach_records(id) on delete cascade,
  playlist_id uuid not null references public.playlists(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (outreach_record_id, playlist_id)
);
create index if not exists outreach_record_playlist_targets_playlist_idx
  on public.outreach_record_playlist_targets(playlist_id, outreach_record_id);
alter table public.outreach_record_playlist_targets enable row level security;
revoke all on public.outreach_record_playlist_targets from anon, authenticated;
grant all on public.outreach_record_playlist_targets to service_role;
