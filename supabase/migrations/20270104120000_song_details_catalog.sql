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
