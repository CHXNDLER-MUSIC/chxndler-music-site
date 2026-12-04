-- Playlist outreach uses shared curator and playlist records, while pitches,
-- invitations and placements remain scoped to a song and recording.
create table if not exists public.song_targeting_profiles (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  recording_key text not null default 'primary',
  profile jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(song_id, recording_key)
);

create table if not exists public.playlist_curators (
  id uuid primary key default gen_random_uuid(),
  first_name text,
  full_name text,
  organization text,
  email text,
  website_url text,
  instagram_url text,
  submission_url text,
  preferred_contact_method text,
  submission_instructions text,
  contact_source_url text,
  verified_at timestamptz,
  notes text,
  last_contacted_at timestamptz,
  do_not_contact boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists playlist_curators_email_unique on public.playlist_curators(lower(email)) where email is not null and email <> '';
create index if not exists playlist_curators_name_idx on public.playlist_curators(lower(coalesce(full_name, organization, '')));

create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  curator_id uuid references public.playlist_curators(id) on delete set null,
  playlist_name text not null,
  spotify_playlist_id text,
  playlist_url text,
  playlist_artwork_url text,
  playlist_description text,
  follower_count bigint,
  genres text[] not null default '{}',
  moods text[] not null default '{}',
  playlist_categories text[] not null default '{}',
  featured_artists text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists playlists_spotify_id_unique on public.playlists(spotify_playlist_id) where spotify_playlist_id is not null and spotify_playlist_id <> '';
create unique index if not exists playlists_url_unique on public.playlists(lower(trim(trailing '/' from playlist_url))) where playlist_url is not null and playlist_url <> '';
create index if not exists playlists_name_idx on public.playlists(lower(playlist_name));
create index if not exists playlists_curator_idx on public.playlists(curator_id);

create table if not exists public.playlist_opportunities (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  recording_key text not null default 'primary',
  curator_id uuid references public.playlist_curators(id) on delete set null,
  status text not null default 'Suggested' check(status in ('Suggested','Draft Ready','Sent','Replied','Placed','Declined')),
  match_reason text,
  email_subject text,
  email_pitch text,
  personal_note text,
  follow_up_at date,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(song_id, recording_key, curator_id)
);
create index if not exists playlist_opportunities_song_status_idx on public.playlist_opportunities(song_id,status,follow_up_at);
create index if not exists playlist_opportunities_curator_idx on public.playlist_opportunities(curator_id,updated_at desc);

create table if not exists public.playlist_opportunity_items (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.playlist_opportunities(id) on delete cascade,
  playlist_id uuid not null references public.playlists(id) on delete restrict,
  match_reason text,
  placement_status text not null default 'Pending' check(placement_status in ('Pending','Placed','Declined')),
  placement_date date,
  placement_notes text,
  created_at timestamptz not null default now(),
  unique(opportunity_id,playlist_id)
);
create index if not exists playlist_opportunity_items_playlist_idx on public.playlist_opportunity_items(playlist_id);

create table if not exists public.playlist_invitations (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.playlist_opportunities(id) on delete cascade,
  curator_id uuid references public.playlist_curators(id) on delete set null,
  song_id uuid not null references public.songs(id) on delete cascade,
  recording_key text not null,
  demo_version_id uuid references public.collab_demo_versions(id) on delete set null,
  token_hash text not null unique,
  token_ciphertext text,
  personal_note text not null default '',
  status text not null default 'active' check(status in ('active','revoked')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists playlist_invitations_opportunity_idx on public.playlist_invitations(opportunity_id,created_at desc);

create table if not exists public.playlist_invitation_responses (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.playlist_invitations(id) on delete cascade,
  response text not null check(response in ('Interested','Not a fit','Other')),
  message text not null default '',
  considered_playlist_ids uuid[] not null default '{}',
  submission_key text not null,
  created_at timestamptz not null default now(),
  unique(invitation_id,submission_key)
);
create index if not exists playlist_invitation_responses_time_idx on public.playlist_invitation_responses(invitation_id,created_at desc);

create table if not exists public.playlist_outreach_activity (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.playlist_opportunities(id) on delete cascade,
  invitation_id uuid references public.playlist_invitations(id) on delete set null,
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  happened_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists playlist_outreach_activity_opportunity_idx on public.playlist_outreach_activity(opportunity_id,happened_at desc);

create table if not exists public.playlist_import_history (
  id uuid primary key default gen_random_uuid(),
  imported_by text not null,
  source_name text,
  added_count integer not null default 0,
  updated_count integer not null default 0,
  skipped_count integer not null default 0,
  invalid_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- Server routes use the service role after admin authorization. Recipients get
-- only the narrowly scoped token endpoints, never direct table access.
do $$ declare table_name text; begin
  foreach table_name in array array['song_targeting_profiles','playlist_curators','playlists','playlist_opportunities','playlist_opportunity_items','playlist_invitations','playlist_invitation_responses','playlist_outreach_activity','playlist_import_history'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, authenticated', table_name);
    execute format('grant all on public.%I to service_role', table_name);
  end loop;
end $$;
