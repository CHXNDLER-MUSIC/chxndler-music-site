-- CHXNDLER playlist directory import templates
--
-- Load CSV/JSON rows into temporary staging tables, then run the upserts below
-- in one transaction. The staging table definitions intentionally contain
-- only researched fields. Do not put guessed ownership, email, or verification
-- values into these tables.
--
-- Repeatability: contact identity uses normalized email; playlist identity uses
-- platform ID, then normalized URL, then the stable import_source_key. Never
-- deduplicate by playlist name. Associations require an explicit evidence URL.
-- Unknown values stay NULL; blank or unverified values never erase research.

begin;
select pg_advisory_xact_lock(hashtext('chxndler-playlist-directory-import'));

create temporary table if not exists import_curators (
  import_key text,
  import_source_key text,
  first_name text,
  last_name text,
  display_name text,
  email text,
  organization text,
  role_title text,
  contact_type text,
  website_url text,
  social_profiles jsonb,
  categories text[],
  source_url text,
  verified_at timestamptz,
  internal_notes text,
  outreach_eligible boolean
) on commit drop;

create temporary table if not exists import_playlists (
  import_key text,
  import_source_key text,
  playlist_name text,
  platform text,
  platform_playlist_id text,
  playlist_url text,
  playlist_artwork_url text,
  playlist_description text,
  genres text[],
  secondary_genres text[],
  subgenres text[],
  moods text[],
  similar_artists text[],
  reference_tracks text[],
  lyrical_themes text[],
  aesthetic_characteristics text[],
  energy_characteristics text[],
  production_styles text[],
  listening_contexts text[],
  song_types text[],
  playlist_type text,
  track_count integer,
  last_activity_at timestamptz,
  update_frequency text,
  vocal_preferences text[],
  language_preferences text[],
  explicit_lyrics_preferences text[],
  musical_keys text[],
  bpm_min integer,
  bpm_max integer,
  release_statuses text[],
  release_date_from date,
  release_date_to date,
  follower_count bigint,
  submission_method text,
  submission_platform text,
  submission_scope text,
  submission_url text,
  submission_email text,
  submission_guidelines text,
  submission_cost numeric(10,2),
  submission_currency text,
  accepts_unsolicited text,
  availability_status text,
  confirmed_requirements jsonb,
  source_url text,
  date_researched date,
  last_verified_at timestamptz,
  research_status text,
  research_confidence numeric(4,3),
  missing_information text[],
  internal_notes text
) on commit drop;

create temporary table if not exists import_playlist_contacts (
  playlist_import_key text,
  contact_email text,
  contact_import_source_key text,
  relationship_type text,
  is_primary boolean,
  verification_source text,
  last_verified_at timestamptz
) on commit drop;

create temporary table if not exists import_suggested_playlist_targets (
  song_title text,
  playlist_import_key text,
  contact_email text,
  match_reason text,
  submission_method text
) on commit drop;

-- For psql imports, use commands like:
-- \copy import_curators (...) from '/path/curators.csv' with (format csv, header true)
-- \copy import_playlists (...) from '/path/playlists.csv' with (format csv, header true)
-- In Supabase SQL Editor, insert JSON rows into the temporary tables first.

-- 1) CONTACTS: exact normalized email match; do not create records without email
-- identity. Existing populated data wins unless an incoming row has a newer
-- explicit verification date. Empty imported values never erase data.
with incoming as (
  select distinct on (lower(trim(email))) *
  from import_curators
  where nullif(trim(email), '') is not null or nullif(trim(import_source_key),'') is not null
  order by coalesce(lower(trim(email)), lower(trim(import_source_key))), verified_at desc nulls last
), matched as (
  select i.*, c.id as contact_id, c.verified_at as old_verified_at
  from incoming i
  join lateral (
    select id, verified_at from public.marketing_contacts
    where (nullif(trim(i.email),'') is not null and lower(trim(email)) = lower(trim(i.email)))
       or (nullif(trim(i.import_source_key),'') is not null and import_source_key=i.import_source_key)
    order by created_at, id limit 1
  ) c on true
)
update public.marketing_contacts c set
  import_source_key = coalesce(c.import_source_key,nullif(m.import_source_key,'')),
  first_name = coalesce(nullif(c.first_name,''), nullif(m.first_name,'')),
  last_name = coalesce(nullif(c.last_name,''), nullif(m.last_name,'')),
  display_name = case when m.verified_at is not null and (m.old_verified_at is null or m.verified_at >= m.old_verified_at) then coalesce(nullif(m.display_name,''), c.display_name) else coalesce(c.display_name, nullif(m.display_name,'')) end,
  venue = case when m.verified_at is not null and (m.old_verified_at is null or m.verified_at >= m.old_verified_at) then coalesce(nullif(m.organization,''), c.venue) else coalesce(c.venue, nullif(m.organization,'')) end,
  role_title = case when m.verified_at is not null and (m.old_verified_at is null or m.verified_at >= m.old_verified_at) then coalesce(nullif(m.role_title,''), c.role_title) else coalesce(c.role_title, nullif(m.role_title,'')) end,
  contact_type = coalesce(c.contact_type, nullif(m.contact_type,'')),
  email = coalesce(c.email, lower(trim(m.email))),
  website_url = coalesce(c.website_url, nullif(m.website_url,'')),
  social_profiles = coalesce(nullif(c.social_profiles, '{}'::jsonb), m.social_profiles, '{}'::jsonb),
  categories = (select array(select distinct x from unnest(coalesce(c.categories,'{}') || coalesce(m.categories,'{}') || array['Playlist']::text[]) x where x <> '')),
  industry_category = coalesce(c.industry_category, 'Playlist'),
  source_url = coalesce(c.source_url, nullif(m.source_url,'')),
  verified_at = greatest(c.verified_at, m.verified_at),
  note = coalesce(c.note, nullif(m.internal_notes,'')),
  updated_at = now()
from matched m where c.id = m.contact_id;

insert into public.marketing_contacts (
  import_source_key,first_name,last_name,display_name,email,venue,role_title,contact_type,website_url,
  social_profiles,categories,industry_category,source_url,verified_at,note,outreach_eligible
)
select nullif(i.import_source_key,''),nullif(i.first_name,''), nullif(i.last_name,''), nullif(i.display_name,''), lower(trim(i.email)),
  nullif(i.organization,''), nullif(i.role_title,''), nullif(i.contact_type,''), nullif(i.website_url,''),
  coalesce(i.social_profiles,'{}'::jsonb), coalesce(i.categories,array['Playlist']::text[]), 'Playlist',
  nullif(i.source_url,''), i.verified_at, nullif(i.internal_notes,''), coalesce(i.outreach_eligible,true)
from import_curators i
where (nullif(trim(i.email),'') is not null or nullif(trim(i.import_source_key),'') is not null)
  and not exists (select 1 from public.marketing_contacts c where (nullif(trim(i.email),'') is not null and lower(trim(c.email))=lower(trim(i.email))) or (nullif(trim(i.import_source_key),'') is not null and c.import_source_key=i.import_source_key));

-- 2) PLAYLISTS: platform ID is strongest identity, normalized URL is fallback.
-- Existing verified values are not replaced by unverified/empty imports.
with incoming as (
  select distinct on (lower(trim(platform)), coalesce(nullif(trim(platform_playlist_id),''), regexp_replace(lower(trim(playlist_url)), '/+$',''), nullif(trim(import_source_key),''), nullif(trim(import_key),'')))
    *
  from import_playlists where nullif(trim(playlist_name),'') is not null and nullif(trim(platform),'') is not null
  order by lower(trim(platform)), coalesce(nullif(trim(platform_playlist_id),''), regexp_replace(lower(trim(playlist_url)), '/+$',''), nullif(trim(import_source_key),''), nullif(trim(import_key),'')), last_verified_at desc nulls last
), matched as (
  select i.*, p.id as playlist_id, p.last_verified_at as old_verified_at
  from incoming i
  join lateral (
    select id,last_verified_at from public.playlists p
    where (nullif(trim(i.platform_playlist_id),'') is not null and lower(p.platform)=lower(i.platform) and p.platform_playlist_id=i.platform_playlist_id)
       or (nullif(trim(i.playlist_url),'') is not null and regexp_replace(lower(trim(p.playlist_url)), '/+$','')=regexp_replace(lower(trim(i.playlist_url)), '/+$',''))
       or (nullif(trim(i.import_source_key),'') is not null and p.import_source_key=i.import_source_key)
    order by id limit 1
  ) p on true
)
update public.playlists p set
  import_source_key = coalesce(p.import_source_key,nullif(m.import_source_key,'')),
  playlist_name = case when p.playlist_name is null or (m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at)) then coalesce(nullif(m.playlist_name,''),p.playlist_name) else p.playlist_name end,
  platform = coalesce(nullif(m.platform,''),p.platform),
  platform_playlist_id = coalesce(p.platform_playlist_id,nullif(m.platform_playlist_id,'')),
  playlist_url = coalesce(p.playlist_url,nullif(m.playlist_url,'')),
  playlist_artwork_url = coalesce(p.playlist_artwork_url,nullif(m.playlist_artwork_url,'')),
  playlist_description = coalesce(p.playlist_description,nullif(m.playlist_description,'')),
  genres = case when m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at) then coalesce(nullif(m.genres,'{}'),p.genres) when cardinality(coalesce(p.genres,'{}'))=0 then coalesce(m.genres,p.genres) else p.genres end,
  secondary_genres = case when m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at) then coalesce(nullif(m.secondary_genres,'{}'),p.secondary_genres) when cardinality(coalesce(p.secondary_genres,'{}'))=0 then coalesce(m.secondary_genres,p.secondary_genres) else p.secondary_genres end,
  moods = case when m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at) then coalesce(nullif(m.moods,'{}'),p.moods) when cardinality(coalesce(p.moods,'{}'))=0 then coalesce(m.moods,p.moods) else p.moods end,
  similar_artists = case when m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at) then coalesce(nullif(m.similar_artists,'{}'),p.similar_artists) when cardinality(coalesce(p.similar_artists,'{}'))=0 then coalesce(m.similar_artists,p.similar_artists) else p.similar_artists end,
  vocal_preferences = case when m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at) then coalesce(nullif(m.vocal_preferences,'{}'),p.vocal_preferences) when cardinality(coalesce(p.vocal_preferences,'{}'))=0 then coalesce(m.vocal_preferences,p.vocal_preferences) else p.vocal_preferences end,
  language_preferences = case when m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at) then coalesce(nullif(m.language_preferences,'{}'),p.language_preferences) when cardinality(coalesce(p.language_preferences,'{}'))=0 then coalesce(m.language_preferences,p.language_preferences) else p.language_preferences end,
  follower_count = case when m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at) then coalesce(m.follower_count,p.follower_count) else coalesce(p.follower_count,m.follower_count) end,
  submission_method = coalesce(p.submission_method,nullif(m.submission_method,'')),
  submission_url = coalesce(p.submission_url,nullif(m.submission_url,'')),
  submission_email = coalesce(p.submission_email,nullif(m.submission_email,'')),
  submission_guidelines = coalesce(p.submission_guidelines,nullif(m.submission_guidelines,'')),
  accepts_unsolicited = case when m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at) then coalesce(nullif(m.accepts_unsolicited,''),p.accepts_unsolicited) else p.accepts_unsolicited end,
  availability_status = case when m.last_verified_at is not null and (m.old_verified_at is null or m.last_verified_at >= m.old_verified_at) then coalesce(nullif(m.availability_status,''),p.availability_status) else p.availability_status end,
  source_url = coalesce(p.source_url,nullif(m.source_url,'')),
  last_verified_at = greatest(p.last_verified_at,m.last_verified_at),
  notes = coalesce(p.notes,nullif(m.internal_notes,'')),
  subgenres = case when cardinality(coalesce(p.subgenres,'{}'))=0 then coalesce(m.subgenres,p.subgenres) else p.subgenres end,
  reference_tracks = case when cardinality(coalesce(p.reference_tracks,'{}'))=0 then coalesce(m.reference_tracks,p.reference_tracks) else p.reference_tracks end,
  lyrical_themes = case when cardinality(coalesce(p.lyrical_themes,'{}'))=0 then coalesce(m.lyrical_themes,p.lyrical_themes) else p.lyrical_themes end,
  aesthetic_characteristics = case when cardinality(coalesce(p.aesthetic_characteristics,'{}'))=0 then coalesce(m.aesthetic_characteristics,p.aesthetic_characteristics) else p.aesthetic_characteristics end,
  energy_characteristics = case when cardinality(coalesce(p.energy_characteristics,'{}'))=0 then coalesce(m.energy_characteristics,p.energy_characteristics) else p.energy_characteristics end,
  production_styles = case when cardinality(coalesce(p.production_styles,'{}'))=0 then coalesce(m.production_styles,p.production_styles) else p.production_styles end,
  listening_contexts = case when cardinality(coalesce(p.listening_contexts,'{}'))=0 then coalesce(m.listening_contexts,p.listening_contexts) else p.listening_contexts end,
  song_types = case when cardinality(coalesce(p.song_types,'{}'))=0 then coalesce(m.song_types,p.song_types) else p.song_types end,
  playlist_type = case when p.playlist_type='unknown' then coalesce(nullif(m.playlist_type,''),p.playlist_type) else p.playlist_type end,
  track_count = coalesce(p.track_count,m.track_count), last_activity_at = coalesce(p.last_activity_at,m.last_activity_at), update_frequency = coalesce(p.update_frequency,nullif(m.update_frequency,'')),
  explicit_lyrics_preferences = case when cardinality(coalesce(p.explicit_lyrics_preferences,'{}'))=0 then coalesce(m.explicit_lyrics_preferences,p.explicit_lyrics_preferences) else p.explicit_lyrics_preferences end,
  musical_keys = case when cardinality(coalesce(p.musical_keys,'{}'))=0 then coalesce(m.musical_keys,p.musical_keys) else p.musical_keys end,
  bpm_min = coalesce(p.bpm_min,m.bpm_min), bpm_max = coalesce(p.bpm_max,m.bpm_max),
  release_statuses = case when cardinality(coalesce(p.release_statuses,'{}'))=0 then coalesce(m.release_statuses,p.release_statuses) else p.release_statuses end,
  release_date_from = coalesce(p.release_date_from,m.release_date_from), release_date_to = coalesce(p.release_date_to,m.release_date_to),
  submission_platform = coalesce(p.submission_platform,nullif(m.submission_platform,'')), submission_scope = case when p.submission_scope='unknown' then coalesce(nullif(m.submission_scope,''),p.submission_scope) else p.submission_scope end,
  submission_cost = coalesce(p.submission_cost,m.submission_cost), submission_currency = coalesce(p.submission_currency,nullif(m.submission_currency,'')),
  confirmed_requirements = case when p.confirmed_requirements='{}'::jsonb then coalesce(m.confirmed_requirements,p.confirmed_requirements) else p.confirmed_requirements end,
  date_researched = coalesce(p.date_researched,m.date_researched), research_status = case when p.research_status in ('unverified','needs_research') then coalesce(nullif(m.research_status,''),p.research_status) else p.research_status end,
  research_confidence = coalesce(p.research_confidence,m.research_confidence), missing_information = coalesce(nullif(m.missing_information,'{}'),p.missing_information), updated_at=now()
from matched m where p.id=m.playlist_id;

insert into public.playlists (
  import_source_key,playlist_name,platform,platform_playlist_id,playlist_url,playlist_artwork_url,playlist_description,
  genres,secondary_genres,subgenres,moods,similar_artists,reference_tracks,lyrical_themes,aesthetic_characteristics,
  energy_characteristics,production_styles,listening_contexts,song_types,playlist_type,track_count,last_activity_at,update_frequency,
  vocal_preferences,language_preferences,explicit_lyrics_preferences,musical_keys,bpm_min,bpm_max,release_statuses,release_date_from,release_date_to,follower_count,
  submission_method,submission_platform,submission_scope,submission_url,submission_email,submission_guidelines,submission_cost,submission_currency,accepts_unsolicited,
  availability_status,confirmed_requirements,source_url,date_researched,last_verified_at,research_status,research_confidence,missing_information,notes
)
select nullif(i.import_source_key,''),nullif(i.playlist_name,''),nullif(i.platform,''),nullif(i.platform_playlist_id,''),nullif(i.playlist_url,''),
  nullif(i.playlist_artwork_url,''),nullif(i.playlist_description,''),coalesce(i.genres,'{}'),coalesce(i.secondary_genres,'{}'),coalesce(i.subgenres,'{}'),coalesce(i.moods,'{}'),coalesce(i.similar_artists,'{}'),coalesce(i.reference_tracks,'{}'),coalesce(i.lyrical_themes,'{}'),coalesce(i.aesthetic_characteristics,'{}'),
  coalesce(i.energy_characteristics,'{}'),coalesce(i.production_styles,'{}'),coalesce(i.listening_contexts,'{}'),coalesce(i.song_types,'{}'),coalesce(i.playlist_type,'unknown'),i.track_count,i.last_activity_at,nullif(i.update_frequency,''),
  coalesce(i.vocal_preferences,'{}'),coalesce(i.language_preferences,'{}'),coalesce(i.explicit_lyrics_preferences,'{}'),coalesce(i.musical_keys,'{}'),i.bpm_min,i.bpm_max,coalesce(i.release_statuses,'{}'),i.release_date_from,i.release_date_to,i.follower_count,
  nullif(i.submission_method,''),nullif(i.submission_platform,''),coalesce(nullif(i.submission_scope,''),'unknown'),nullif(i.submission_url,''),nullif(i.submission_email,''),nullif(i.submission_guidelines,''),i.submission_cost,nullif(i.submission_currency,''),coalesce(nullif(i.accepts_unsolicited,''),'unknown'),
  coalesce(nullif(i.availability_status,''),'unknown'),coalesce(i.confirmed_requirements,'{}'::jsonb),nullif(i.source_url,''),i.date_researched,i.last_verified_at,coalesce(i.research_status,'unverified'),i.research_confidence,coalesce(i.missing_information,'{}'),nullif(i.internal_notes,'')
from import_playlists i
where nullif(trim(i.playlist_name),'') is not null and nullif(trim(i.platform),'') is not null
  and (nullif(trim(i.platform_playlist_id),'') is not null or nullif(trim(i.playlist_url),'') is not null or nullif(trim(i.import_source_key),'') is not null)
  and not exists (
    select 1 from public.playlists p where
      (nullif(trim(i.platform_playlist_id),'') is not null and lower(p.platform)=lower(i.platform) and p.platform_playlist_id=i.platform_playlist_id)
      or (nullif(trim(i.playlist_url),'') is not null and regexp_replace(lower(trim(p.playlist_url)), '/+$','')=regexp_replace(lower(trim(i.playlist_url)), '/+$',''))
      or (nullif(trim(i.import_source_key),'') is not null and p.import_source_key=i.import_source_key)
  );

-- Preserve all source URLs as separate verification records. Re-running the
-- same import is safe because source URLs are unique per person or playlist.
insert into public.industry_research_sources
  (playlist_id,source_url,verification_status,confidence,checked_at,evidence)
select p.id,trim(i.source_url),
  case when i.research_status in ('verified','partially_verified','outdated') then i.research_status else 'unverified' end,
  i.research_confidence,coalesce(i.last_verified_at,i.date_researched::timestamptz),nullif(i.internal_notes,'')
from import_playlists i
join public.playlists p on
  (nullif(trim(i.platform_playlist_id),'') is not null and lower(p.platform)=lower(i.platform) and p.platform_playlist_id=i.platform_playlist_id)
  or (nullif(trim(i.playlist_url),'') is not null and regexp_replace(lower(trim(p.playlist_url)), '/+$','')=regexp_replace(lower(trim(i.playlist_url)), '/+$',''))
  or (nullif(trim(i.import_source_key),'') is not null and p.import_source_key=i.import_source_key)
where nullif(trim(i.source_url),'') is not null
  and not exists (select 1 from public.industry_research_sources r where r.playlist_id=p.id and r.source_url=trim(i.source_url))
on conflict do nothing;

insert into public.industry_research_sources
  (contact_id,source_url,verification_status,confidence,checked_at,evidence)
select c.id,trim(i.source_url),case when i.verified_at is not null then 'verified' else 'unverified' end,null,i.verified_at,nullif(i.internal_notes,'')
from import_curators i
join public.marketing_contacts c on
  (nullif(trim(i.email),'') is not null and lower(trim(c.email))=lower(trim(i.email)))
  or (nullif(trim(i.import_source_key),'') is not null and c.import_source_key=i.import_source_key)
where nullif(trim(i.source_url),'') is not null
  and not exists (select 1 from public.industry_research_sources r where r.contact_id=c.id and r.source_url=trim(i.source_url))
on conflict do nothing;

-- 3) VERIFIED CONTACT ↔ PLAYLIST ASSOCIATIONS only; both identities must
-- resolve to existing rows and every association must carry evidence.
with resolved as (
  select p.id as playlist_id,c.id as contact_id,i.relationship_type,i.verification_source,i.last_verified_at,
    i.is_primary,row_number() over (partition by p.id order by i.is_primary desc nulls last,c.id) as primary_rank
  from import_playlist_contacts i
  join import_playlists ip on ip.import_key=i.playlist_import_key
  join lateral (select id from public.playlists p where
    (nullif(trim(ip.platform_playlist_id),'') is not null and lower(p.platform)=lower(ip.platform) and p.platform_playlist_id=ip.platform_playlist_id)
    or (nullif(trim(ip.playlist_url),'') is not null and regexp_replace(lower(trim(p.playlist_url)), '/+$','')=regexp_replace(lower(trim(ip.playlist_url)), '/+$',''))
    or (nullif(trim(ip.import_source_key),'') is not null and p.import_source_key=ip.import_source_key) order by id limit 1) p on true
  join lateral (select id from public.marketing_contacts c where
    (nullif(trim(i.contact_email),'') is not null and lower(trim(c.email))=lower(trim(i.contact_email)))
    or (nullif(trim(i.contact_import_source_key),'') is not null and c.import_source_key=i.contact_import_source_key)
    order by created_at,id limit 1) c on true
  where nullif(trim(i.verification_source),'') is not null
)
insert into public.playlist_contacts (playlist_id,contact_id,relationship_type,verification_source,last_verified_at,is_primary)
select r.playlist_id,r.contact_id,nullif(r.relationship_type,''),nullif(r.verification_source,''),r.last_verified_at,
  coalesce(r.is_primary,false) and r.primary_rank=1 and not exists (
    select 1 from public.playlist_contacts current_primary
    where current_primary.playlist_id=r.playlist_id and current_primary.is_primary
      and current_primary.contact_id<>r.contact_id
  )
from resolved r
on conflict (playlist_id,contact_id) do update set
  relationship_type=coalesce(public.playlist_contacts.relationship_type,excluded.relationship_type),
  verification_source=coalesce(public.playlist_contacts.verification_source,excluded.verification_source),
  last_verified_at=greatest(public.playlist_contacts.last_verified_at,excluded.last_verified_at),
  is_primary=public.playlist_contacts.is_primary or excluded.is_primary;

-- 4) SUGGESTED OUTREACH for one or more song titles and researched playlists.
-- The contact may be blank for a verified form route; a playlist in the
-- directory alone never creates outreach. ON CONFLICT makes reruns safe.
insert into public.outreach_records (
  category,record_type,song_id,song_title,playlist_id,contact_id,contact_name,contact_email,
  playlist_name,platform,link,opportunity_url,contact_method,match_reason,status,created_at,updated_at
)
select 'Playlists','opportunity',s.id,s.title,p.id,c.id,
  concat_ws(' ',c.first_name,c.last_name),c.email,p.playlist_name,p.platform,p.playlist_url,
  p.submission_url,case when c.id is not null then 'email' else coalesce(nullif(i.submission_method,''),p.submission_method) end,
  nullif(i.match_reason,''),'Suggested',now(),now()
from import_suggested_playlist_targets i
join public.songs s on lower(trim(s.title))=lower(trim(i.song_title))
join import_playlists ip on ip.import_key=i.playlist_import_key
join lateral (select id,playlist_name,platform,playlist_url,submission_url,submission_method from public.playlists p where
  (nullif(trim(ip.platform_playlist_id),'') is not null and lower(p.platform)=lower(ip.platform) and p.platform_playlist_id=ip.platform_playlist_id)
  or (nullif(trim(ip.playlist_url),'') is not null and regexp_replace(lower(trim(p.playlist_url)), '/+$','')=regexp_replace(lower(trim(ip.playlist_url)), '/+$',''))
  or (nullif(trim(ip.import_source_key),'') is not null and p.import_source_key=ip.import_source_key) order by id limit 1) p on true
left join lateral (select c.id,c.first_name,c.last_name,c.email from public.playlist_contacts pc join public.marketing_contacts c on c.id=pc.contact_id
  where pc.playlist_id=p.id and c.outreach_eligible is distinct from false and c.connection_status <> 'do_not_contact'
  and nullif(trim(c.email),'') is not null
  and (nullif(trim(i.contact_email),'') is null or lower(trim(c.email))=lower(trim(i.contact_email))) order by pc.is_primary desc,c.created_at limit 1) c on true
where (c.id is not null or (p.submission_url is not null and p.submission_method is not null and p.availability_status not in ('paused','closed') and p.accepts_unsolicited <> 'no'))
on conflict (song_id,playlist_id) where category='Playlists' and song_id is not null and playlist_id is not null and legacy_playlist_item_id is null do nothing;

commit;

-- To inspect an import's resolved identities before the Suggested insert, run:
-- select s.title,p.playlist_name,p.platform,pc.first_name,pc.last_name,pc.email
-- from import_suggested_playlist_targets i
-- join public.songs s on lower(trim(s.title))=lower(trim(i.song_title))
-- join import_playlists ip on ip.import_key=i.playlist_import_key
-- join public.playlists p on (p.platform_playlist_id=ip.platform_playlist_id and lower(p.platform)=lower(ip.platform))
-- left join public.playlist_contacts l on l.playlist_id=p.id
-- left join public.marketing_contacts pc on pc.id=l.contact_id;
