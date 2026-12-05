-- Complete the shared playlist and contact directory without replacing legacy IDs.
alter table public.marketing_contacts
  add column if not exists display_name text,
  add column if not exists contact_type text,
  add column if not exists source_url text,
  add column if not exists verified_at timestamptz,
  add column if not exists outreach_eligible boolean not null default true;

alter table public.playlists
  add column if not exists platform_playlist_id text,
  add column if not exists secondary_genres text[] not null default '{}',
  add column if not exists similar_artists text[] not null default '{}',
  add column if not exists vocal_preferences text[] not null default '{}',
  add column if not exists language_preferences text[] not null default '{}',
  add column if not exists submission_url text,
  add column if not exists submission_email text,
  add column if not exists submission_guidelines text,
  add column if not exists accepts_unsolicited text not null default 'unknown',
  add column if not exists availability_status text not null default 'unknown',
  add column if not exists source_url text,
  add column if not exists last_verified_at timestamptz;

alter table public.playlists drop constraint if exists playlists_accepts_unsolicited_check;
alter table public.playlists add constraint playlists_accepts_unsolicited_check
  check (accepts_unsolicited in ('yes','no','unknown'));
alter table public.playlists drop constraint if exists playlists_availability_status_check;
alter table public.playlists add constraint playlists_availability_status_check
  check (availability_status in ('active','paused','closed','unknown'));
create unique index if not exists playlists_platform_id_unique
  on public.playlists(lower(platform), platform_playlist_id)
  where platform_playlist_id is not null and platform_playlist_id <> '';
create index if not exists playlists_directory_platform_idx on public.playlists(platform, lower(playlist_name));
create index if not exists playlists_directory_genres_idx on public.playlists using gin(genres);
create index if not exists playlists_directory_moods_idx on public.playlists using gin(moods);
create index if not exists playlists_directory_artists_idx on public.playlists using gin(similar_artists);

alter table public.playlist_contacts
  add column if not exists relationship_type text,
  add column if not exists verification_source text,
  add column if not exists last_verified_at timestamptz;

alter table public.outreach_records add column if not exists match_reason text;

-- Preserve legacy workflow labels already in use while allowing the playlist
-- lifecycle requested by the directory and outreach UI.
alter table public.outreach_records drop constraint if exists outreach_records_status_check;
alter table public.outreach_records add constraint outreach_records_status_check
  check (status is null or status in ('Suggested','Sent','Replied','Accepted','Placed','Declined',
    'Planned','Contacted','In Discussion','In Conversation','Completed','Closed','Interested','Won','Not interested','Follow-up'));

comment on column public.playlists.accepts_unsolicited is 'yes, no, or unknown; unknown is the default and should not be inferred.';
comment on column public.playlists.availability_status is 'Research status for submissions: active, paused, closed, or unknown.';
comment on column public.playlist_contacts.verification_source is 'Evidence that this contact is associated with this playlist.';
