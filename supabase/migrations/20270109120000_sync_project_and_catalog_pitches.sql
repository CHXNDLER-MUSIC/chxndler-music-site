-- Sync pitches are separate outreach events. Productions and contacts are
-- many-to-many; catalog contents remain editable after a link is shared.
create table if not exists public.sync_productions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  production_type text,
  organization text,
  description text,
  source_url text,
  external_id text,
  soundtrack_references jsonb,
  research_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.sync_productions add column if not exists soundtrack_references jsonb;
create unique index if not exists sync_productions_source_identity_idx
  on public.sync_productions (source_url) where source_url is not null and source_url <> '';
create unique index if not exists sync_productions_external_identity_idx
  on public.sync_productions (external_id) where external_id is not null and external_id <> '';
create index if not exists sync_productions_title_idx on public.sync_productions (lower(title));

create table if not exists public.sync_production_contacts (
  production_id uuid not null references public.sync_productions(id) on delete cascade,
  contact_id uuid not null references public.marketing_contacts(id) on delete cascade,
  relationship text,
  source_url text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (production_id, contact_id)
);
create index if not exists sync_production_contacts_contact_idx on public.sync_production_contacts(contact_id);

create table if not exists public.sync_pitches (
  id uuid primary key default gen_random_uuid(),
  pitch_type text not null check (pitch_type in ('project','catalog')),
  contact_id uuid not null references public.marketing_contacts(id) on delete restrict,
  production_id uuid references public.sync_productions(id) on delete set null,
  title text not null default '',
  message text not null default '',
  status text not null default 'Draft' check (status in ('Draft','Sent','Replied','Follow-up','Licensed','Declined','Closed')),
  sent_at timestamptz,
  reply text,
  follow_up_at date,
  private_token_hash text not null unique,
  private_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sync_pitch_production_type_check check (
    (pitch_type = 'project' and production_id is not null) or
    (pitch_type = 'catalog' and production_id is null)
  )
);
alter table public.sync_pitches add column if not exists private_token text unique;
create index if not exists sync_pitches_contact_idx on public.sync_pitches(contact_id, updated_at desc);
create index if not exists sync_pitches_production_idx on public.sync_pitches(production_id) where production_id is not null;

create table if not exists public.sync_pitch_songs (
  pitch_id uuid not null references public.sync_pitches(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (pitch_id, song_id)
);
create index if not exists sync_pitch_songs_song_idx on public.sync_pitch_songs(song_id);

-- Catalog pitch rows reference a live, curated selection; changes appear at the
-- same private URL without altering the historical project pitches.
create table if not exists public.sync_catalog_songs (
  song_id uuid primary key references public.songs(id) on delete cascade,
  display_order integer not null default 0,
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists public.sync_pitch_responses (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.sync_pitches(id) on delete cascade,
  song_id uuid references public.songs(id) on delete set null,
  sender_name text not null,
  sender_email text not null,
  message text not null,
  created_at timestamptz not null default now()
);
create index if not exists sync_pitch_responses_pitch_idx on public.sync_pitch_responses(pitch_id, created_at desc);

alter table public.sync_productions enable row level security;
alter table public.sync_production_contacts enable row level security;
alter table public.sync_pitches enable row level security;
alter table public.sync_pitch_songs enable row level security;
alter table public.sync_catalog_songs enable row level security;
alter table public.sync_pitch_responses enable row level security;
revoke all on public.sync_productions, public.sync_production_contacts, public.sync_pitches,
  public.sync_pitch_songs, public.sync_catalog_songs, public.sync_pitch_responses from anon, authenticated;
grant all on public.sync_productions, public.sync_production_contacts, public.sync_pitches,
  public.sync_pitch_songs, public.sync_catalog_songs, public.sync_pitch_responses to service_role;

comment on table public.sync_pitch_songs is 'Songs included in an individual sync pitch; catalog pitches resolve current sync_catalog_songs.';
comment on table public.sync_catalog_songs is 'Current editable CHXNDLER sync catalog shared by catalog pitch links.';
