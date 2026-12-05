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
