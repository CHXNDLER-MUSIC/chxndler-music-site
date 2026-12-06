-- Corrected retry: preserves existing outreach statuses including Researching.
-- Corrected retry migration. Uses the defined subgenre column alias.
-- CHXNDLER song details and playlist directory final setup
-- Paste this entire file into Supabase SQL Editor and run.
-- It includes the missing song_details column migration before directory changes.
-- The schema changes are additive and safe to rerun.
begin;

-- Song Details schema required by the admin song editor
-- Song Details is stored alongside the existing per-recording targeting profile.
-- Composition data has one row per song so electric/acoustic recordings share it.
alter table public.song_targeting_profiles
  add column if not exists song_details jsonb not null default '{}'::jsonb;

alter table public.playlists
  add column if not exists energy_preferences text[] not null default '{}',
  add column if not exists production_styles text[] not null default '{}',
  add column if not exists listening_contexts text[] not null default '{}',
  add column if not exists language_preferences text[] not null default '{}',
  add column if not exists song_types text[] not null default '{}',
  add column if not exists release_statuses text[] not null default '{}',
  add column if not exists explicit_lyrics_preferences text[] not null default '{}',
  add column if not exists release_date_from date,
  add column if not exists release_date_to date,
  add column if not exists bpm_min integer,
  add column if not exists bpm_max integer,
  add column if not exists musical_keys text[] not null default '{}';

create table if not exists public.song_composition_details (
  song_id uuid primary key references public.songs(id) on delete cascade,
  details jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Version rows with an explicit acoustic suffix share one composition record.
-- Other songs remain independent until a relationship is established.
create table if not exists public.song_composition_variants (
  song_id uuid primary key references public.songs(id) on delete cascade,
  composition_song_id uuid not null references public.songs(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists song_composition_variants_group_idx on public.song_composition_variants(composition_song_id);
insert into public.song_composition_variants(song_id, composition_song_id)
select variant.id, coalesce(base.id, variant.id)
from public.songs as variant
left join lateral (
  select candidate.id
  from public.songs as candidate
  where lower(candidate.slug) = regexp_replace(lower(variant.slug), '-acoustic$', '')
    and lower(candidate.slug) <> lower(variant.slug)
  order by candidate.created_at asc
  limit 1
) as base on true
on conflict(song_id) do nothing;

create table if not exists public.song_detail_contributors (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  recording_key text not null default 'composition',
  contributor_role text not null check (contributor_role in ('songwriter','composer','lyricist','featured_artist','producer','mixing_engineer','mastering_engineer','master_owner')),
  display_name text not null,
  ownership_share numeric(5,2) check (ownership_share is null or ownership_share between 0 and 100),
  pro text,
  ipi_cae text,
  publisher text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(song_id, recording_key, contributor_role, display_name)
);

-- Seed shared fields from the existing canonical song row without replacing
-- anything if this migration is reapplied after an administrator has edited it.
insert into public.song_composition_details (song_id, details)
select variant.composition_song_id,
  jsonb_strip_nulls(jsonb_build_object(
    'general', jsonb_strip_nulls(jsonb_build_object(
      'meaning', nullif(song.meaning, ''),
      'category', nullif(song.category, ''),
      'song_type', nullif(profile.profile->>'recording_type', ''),
      'languages', case
        when jsonb_typeof(profile.profile->'language') = 'array' then profile.profile->'language'
        when nullif(profile.profile->>'language', '') is not null then jsonb_build_array(profile.profile->>'language')
        else null
      end,
      'lyrical_themes', case when coalesce(cardinality(profile.lyrical_themes), 0) > 0 then to_jsonb(profile.lyrical_themes) else null end
    ))
  ))
from public.song_composition_variants variant
join public.songs song on song.id = variant.composition_song_id
left join lateral (
  select p.profile, p.lyrical_themes
  from public.song_targeting_profiles p
  where p.song_id = song.id
  order by (p.recording_key = 'primary') desc
  limit 1
) profile on true
where jsonb_strip_nulls(jsonb_build_object(
  'meaning', nullif(song.meaning, ''),
  'category', nullif(song.category, ''),
  'song_type', nullif(profile.profile->>'recording_type', ''),
  'language', nullif(profile.profile->>'language', ''),
  'lyrical_themes', case when coalesce(cardinality(profile.lyrical_themes), 0) > 0 then to_jsonb(profile.lyrical_themes) else null end
)) <> '{}'::jsonb
on conflict (song_id) do nothing;
create index if not exists song_detail_contributors_song_idx on public.song_detail_contributors(song_id, recording_key, contributor_role);

alter table public.song_composition_details enable row level security;
revoke all on public.song_composition_details from anon, authenticated;
alter table public.song_composition_variants enable row level security;
revoke all on public.song_composition_variants from anon, authenticated;
alter table public.song_detail_contributors enable row level security;
revoke all on public.song_detail_contributors from anon, authenticated;
grant all on public.song_composition_details, public.song_composition_variants, public.song_detail_contributors to service_role;

-- Preserve the legacy two subgenre columns while copying both values into the
-- shared multi-select profile. No inferred values are added.
update public.song_targeting_profiles as profile
set song_details = jsonb_set(
  coalesce(profile.song_details, '{}'::jsonb),
  '{music}',
  coalesce(profile.song_details->'music', '{}'::jsonb) || jsonb_build_object('subgenres', to_jsonb(array(
    select distinct trim(subgenre)
    from unnest(array[coalesce(song.sub_genre,''), coalesce(song.sub_genre_2,'')]) as genre_tags(subgenre)
    where trim(subgenre) <> ''
  ))),
  true
)
from public.songs as song
where profile.song_id = song.id
  and coalesce(profile.song_details, '{}'::jsonb) #> '{music,subgenres}' is null
  and (coalesce(song.sub_genre,'') <> '' or coalesce(song.sub_genre_2,'') <> '');

insert into public.song_targeting_profiles (song_id, recording_key, subgenres, song_details)
select song.id, 'primary', tags.subgenres,
  jsonb_build_object('music', jsonb_build_object('subgenres', to_jsonb(tags.subgenres)))
from public.songs as song
cross join lateral (
  select array(
    select distinct trim(subgenre)
    from unnest(array[coalesce(song.sub_genre,''), coalesce(song.sub_genre_2,'')]) as genre_tags(subgenre)
    where trim(subgenre) <> ''
  ) as subgenres
) as tags
where cardinality(tags.subgenres) > 0
  and not exists (select 1 from public.song_targeting_profiles p where p.song_id = song.id and p.recording_key = 'primary');

comment on column public.song_targeting_profiles.song_details is
  'Private recording-level Song Details metadata; access through authenticated admin APIs only.';
comment on table public.song_composition_details is
  'Private composition-level Song Details shared by a song’s recordings.';


-- Contact, organization, and research-source prerequisites
-- Extend the existing contact, playlist and outreach directory additively.
-- Existing IDs, notes, links, and sent history remain intact.
alter table public.marketing_contacts
  add column if not exists profile_image_url text,
  add column if not exists biography text,
  add column if not exists department text,
  add column if not exists location text,
  add column if not exists territory text,
  add column if not exists additional_emails text[] not null default '{}',
  add column if not exists preferred_contact_method text,
  add column if not exists submission_url text,
  add column if not exists responsibilities text[] not null default '{}',
  add column if not exists specializations text[] not null default '{}',
  add column if not exists genres_of_interest text[] not null default '{}',
  add column if not exists musical_preferences text[] not null default '{}',
  add column if not exists artists_supported text[] not null default '{}',
  add column if not exists companies_represented text[] not null default '{}',
  add column if not exists projects text[] not null default '{}',
  add column if not exists submission_requirements text,
  add column if not exists professional_affiliations text[] not null default '{}',
  add column if not exists career_history text[] not null default '{}',
  add column if not exists research_notes text,
  add column if not exists research_status text not null default 'needs_research',
  add column if not exists research_confidence numeric(4,3),
  add column if not exists missing_information text[] not null default '{}',
  add column if not exists next_research_action text;

alter table public.marketing_contacts drop constraint if exists marketing_contacts_research_status_check;
alter table public.marketing_contacts add constraint marketing_contacts_research_status_check
  check (research_status in ('verified','partially_verified','needs_research','unverified','outdated'));
alter table public.marketing_contacts drop constraint if exists marketing_contacts_research_confidence_check;
alter table public.marketing_contacts add constraint marketing_contacts_research_confidence_check
  check (research_confidence is null or research_confidence between 0 and 1);
alter table public.marketing_contacts alter column outreach_eligible set default false;
update public.marketing_contacts
set outreach_eligible = false
where outreach_eligible
  and verified_at is null
  and nullif(trim(coalesce(email,'')), '') is null
  and nullif(trim(coalesce(submission_url,'')), '') is null;
create index if not exists marketing_contacts_research_status_idx on public.marketing_contacts(research_status, verified_at desc);

create table if not exists public.industry_companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  website_url text,
  linkedin_url text,
  industry text,
  description text,
  source_url text,
  verification_status text not null default 'unverified' check (verification_status in ('verified','partially_verified','unverified','outdated')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists industry_companies_name_unique on public.industry_companies(lower(trim(name)));
alter table public.marketing_contacts add column if not exists company_id uuid references public.industry_companies(id) on delete set null;
alter table public.playlists add column if not exists organization_id uuid references public.industry_companies(id) on delete set null;

alter table public.playlists
  add column if not exists playlist_type text not null default 'unknown',
  add column if not exists themes text[] not null default '{}',
  add column if not exists listening_contexts text[] not null default '{}',
  add column if not exists energy_characteristics text[] not null default '{}',
  add column if not exists musical_preferences jsonb not null default '{}'::jsonb,
  add column if not exists track_count integer,
  add column if not exists territory text,
  add column if not exists audience_characteristics text,
  add column if not exists update_frequency text,
  add column if not exists last_activity_at timestamptz,
  add column if not exists research_status text not null default 'unverified',
  add column if not exists research_confidence numeric(4,3),
  add column if not exists missing_information text[] not null default '{}',
  add column if not exists next_research_action text;
alter table public.playlists drop constraint if exists playlists_type_check;
alter table public.playlists add constraint playlists_type_check
  check (playlist_type in ('editorial','independent','algorithmic','brand_owned','artist_curated','network_submission','other','unknown'));
alter table public.playlists drop constraint if exists playlists_research_status_check;
alter table public.playlists add constraint playlists_research_status_check
  check (research_status in ('verified','partially_verified','needs_research','unverified','outdated'));
alter table public.playlists drop constraint if exists playlists_research_confidence_check;
alter table public.playlists add constraint playlists_research_confidence_check
  check (research_confidence is null or research_confidence between 0 and 1);
alter table public.playlists drop constraint if exists playlists_track_count_check;
alter table public.playlists add constraint playlists_track_count_check check (track_count is null or track_count >= 0);
create index if not exists playlists_directory_type_idx on public.playlists(playlist_type, research_status);
create index if not exists playlists_directory_followers_idx on public.playlists(follower_count desc nulls last);

-- Preserve evidence and verification history as separate source records.
create table if not exists public.industry_research_sources (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.marketing_contacts(id) on delete cascade,
  playlist_id uuid references public.playlists(id) on delete cascade,
  company_id uuid references public.industry_companies(id) on delete cascade,
  source_url text not null,
  source_title text,
  evidence text,
  verification_status text not null default 'unverified' check (verification_status in ('verified','partially_verified','unverified','outdated','disputed')),
  confidence numeric(4,3) check (confidence is null or confidence between 0 and 1),
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(contact_id, playlist_id, company_id) = 1)
);
create index if not exists industry_research_sources_contact_idx on public.industry_research_sources(contact_id, checked_at desc) where contact_id is not null;
create index if not exists industry_research_sources_playlist_idx on public.industry_research_sources(playlist_id, checked_at desc) where playlist_id is not null;

create table if not exists public.industry_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  project_type text,
  organization_id uuid references public.industry_companies(id) on delete set null,
  description text,
  source_url text,
  verification_status text not null default 'unverified' check (verification_status in ('verified','partially_verified','unverified','outdated')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.industry_project_credits (
  project_id uuid not null references public.industry_projects(id) on delete cascade,
  contact_id uuid not null references public.marketing_contacts(id) on delete cascade,
  credit_role text,
  source_id uuid references public.industry_research_sources(id) on delete set null,
  primary key (project_id, contact_id, credit_role)
);

-- Research-only records remain attached to their original outreach row.
create table if not exists public.outreach_research_staging (
  id uuid primary key default gen_random_uuid(),
  outreach_record_id uuid not null unique references public.outreach_records(id) on delete cascade,
  research_kind text not null default 'playlist_contact',
  display_title text,
  organization text,
  raw_data jsonb not null default '{}'::jsonb,
  source_urls text[] not null default '{}',
  research_status text not null default 'needs_research' check (research_status in ('verified','partially_verified','needs_research','unverified','outdated')),
  missing_information text[] not null default '{}',
  next_research_action text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.outreach_research_staging(outreach_record_id, research_kind, display_title, organization, raw_data, source_urls, missing_information, next_research_action)
select id, 'playlist_contact', coalesce(nullif(playlist_name,''), nullif(target_name,''), nullif(contact_name,'')), nullif(platform,''),
       jsonb_strip_nulls(coalesce(raw_data,'{}'::jsonb) || jsonb_build_object('original_email', email, 'original_contact_email', contact_email, 'original_notes', notes, 'original_linkedin_url', linkedin_url, 'original_playlist_name', playlist_name)),
       array_remove(array[nullif(link,''), nullif(linkedin_url,'')], null),
       array_remove(array[case when nullif(song_id::text,'') is null then 'song_id' end, case when nullif(playlist_id::text,'') is null then 'playlist_id' end, case when contact_id is null then 'verified_contact' end], null),
       'Review the original target and source before promoting this research record.'
from public.outreach_records
where category in ('Playlists','PLAYLIST','PLAYLISTS') and record_type = 'opportunity' and song_id is null
on conflict (outreach_record_id) do nothing;
update public.outreach_records record
set record_type = 'prospect', updated_at = now()
where exists (select 1 from public.outreach_research_staging staging where staging.outreach_record_id = record.id)
  and record.record_type = 'opportunity';

do $$ declare table_name text; begin
  foreach table_name in array array['industry_companies','industry_research_sources','industry_projects','industry_project_credits','outreach_research_staging'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, authenticated', table_name);
    execute format('grant all on public.%I to service_role', table_name);
  end loop;
end $$;
grant all on public.industry_companies, public.industry_research_sources, public.industry_projects,
  public.industry_project_credits, public.outreach_research_staging to service_role;


-- Playlist submission intelligence extensions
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


commit;
