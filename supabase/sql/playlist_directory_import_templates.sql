-- CHXNDLER playlist directory import templates
--
-- Load CSV/JSON rows into temporary staging tables, then run the upserts below
-- in one transaction. The staging table definitions intentionally contain
-- only researched fields. Do not put guessed ownership, email, or verification
-- values into these tables.
--
-- Repeatability: contact identity uses normalized email; playlist identity uses
-- platform ID, then normalized URL. Associations require an explicit evidence
-- URL. Suggested outreach is unique per song and playlist and uses ON CONFLICT.

begin;
select pg_advisory_xact_lock(hashtext('chxndler-playlist-directory-import'));

create temporary table if not exists import_curators (
  import_key text,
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
  playlist_name text,
  platform text,
  platform_playlist_id text,
  playlist_url text,
  playlist_artwork_url text,
  playlist_description text,
  genres text[],
  secondary_genres text[],
  moods text[],
  similar_artists text[],
  vocal_preferences text[],
  language_preferences text[],
  follower_count bigint,
  submission_method text,
  submission_url text,
  submission_email text,
  submission_guidelines text,
  accepts_unsolicited text,
  availability_status text,
  source_url text,
  last_verified_at timestamptz,
  internal_notes text
) on commit drop;

create temporary table if not exists import_playlist_contacts (
  playlist_import_key text,
  contact_email text,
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
  where nullif(trim(email), '') is not null
  order by lower(trim(email)), verified_at desc nulls last
), matched as (
  select i.*, c.id as contact_id, c.verified_at as old_verified_at
  from incoming i
  join lateral (
    select id, verified_at from public.marketing_contacts
    where lower(trim(email)) = lower(trim(i.email))
    order by created_at, id limit 1
  ) c on true
)
update public.marketing_contacts c set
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
  first_name,last_name,display_name,email,venue,role_title,contact_type,website_url,
  social_profiles,categories,industry_category,source_url,verified_at,note,outreach_eligible
)
select nullif(i.first_name,''), nullif(i.last_name,''), nullif(i.display_name,''), lower(trim(i.email)),
  nullif(i.organization,''), nullif(i.role_title,''), nullif(i.contact_type,''), nullif(i.website_url,''),
  coalesce(i.social_profiles,'{}'::jsonb), coalesce(i.categories,array['Playlist']::text[]), 'Playlist',
  nullif(i.source_url,''), i.verified_at, nullif(i.internal_notes,''), coalesce(i.outreach_eligible,true)
from import_curators i
where nullif(trim(i.email),'') is not null
  and not exists (select 1 from public.marketing_contacts c where lower(trim(c.email))=lower(trim(i.email)));

-- 2) PLAYLISTS: platform ID is strongest identity, normalized URL is fallback.
-- Existing verified values are not replaced by unverified/empty imports.
with incoming as (
  select distinct on (lower(trim(platform)), coalesce(nullif(trim(platform_playlist_id),''), regexp_replace(lower(trim(playlist_url)), '/+$','')))
    *
  from import_playlists where nullif(trim(playlist_name),'') is not null and nullif(trim(platform),'') is not null
  order by lower(trim(platform)), coalesce(nullif(trim(platform_playlist_id),''), regexp_replace(lower(trim(playlist_url)), '/+$','')), last_verified_at desc nulls last
), matched as (
  select i.*, p.id as playlist_id, p.last_verified_at as old_verified_at
  from incoming i
  join lateral (
    select id,last_verified_at from public.playlists p
    where (nullif(trim(i.platform_playlist_id),'') is not null and lower(p.platform)=lower(i.platform) and p.platform_playlist_id=i.platform_playlist_id)
       or (nullif(trim(i.playlist_url),'') is not null and regexp_replace(lower(trim(p.playlist_url)), '/+$','')=regexp_replace(lower(trim(i.playlist_url)), '/+$',''))
    order by id limit 1
  ) p on true
)
update public.playlists p set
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
  notes = coalesce(p.notes,nullif(m.internal_notes,'')), updated_at=now()
from matched m where p.id=m.playlist_id;

insert into public.playlists (
  playlist_name,platform,platform_playlist_id,playlist_url,playlist_artwork_url,playlist_description,
  genres,secondary_genres,moods,similar_artists,vocal_preferences,language_preferences,follower_count,
  submission_method,submission_url,submission_email,submission_guidelines,accepts_unsolicited,
  availability_status,source_url,last_verified_at,notes
)
select nullif(i.playlist_name,''),nullif(i.platform,''),nullif(i.platform_playlist_id,''),nullif(i.playlist_url,''),
  nullif(i.playlist_artwork_url,''),nullif(i.playlist_description,''),coalesce(i.genres,'{}'),coalesce(i.secondary_genres,'{}'),
  coalesce(i.moods,'{}'),coalesce(i.similar_artists,'{}'),coalesce(i.vocal_preferences,'{}'),coalesce(i.language_preferences,'{}'),i.follower_count,
  nullif(i.submission_method,''),nullif(i.submission_url,''),nullif(i.submission_email,''),nullif(i.submission_guidelines,''),
  coalesce(nullif(i.accepts_unsolicited,''),'unknown'),coalesce(nullif(i.availability_status,''),'unknown'),nullif(i.source_url,''),i.last_verified_at,nullif(i.internal_notes,'')
from import_playlists i
where nullif(trim(i.playlist_name),'') is not null and nullif(trim(i.platform),'') is not null
  and not exists (
    select 1 from public.playlists p where
      (nullif(trim(i.platform_playlist_id),'') is not null and lower(p.platform)=lower(i.platform) and p.platform_playlist_id=i.platform_playlist_id)
      or (nullif(trim(i.playlist_url),'') is not null and regexp_replace(lower(trim(p.playlist_url)), '/+$','')=regexp_replace(lower(trim(i.playlist_url)), '/+$',''))
  );

-- 3) VERIFIED CONTACT ↔ PLAYLIST ASSOCIATIONS only; both identities must
-- resolve to existing rows and every association must carry evidence.
with resolved as (
  select p.id as playlist_id,c.id as contact_id,i.relationship_type,i.verification_source,i.last_verified_at,
    i.is_primary,row_number() over (partition by p.id order by i.is_primary desc nulls last,c.id) as primary_rank
  from import_playlist_contacts i
  join import_playlists ip on ip.import_key=i.playlist_import_key
  join lateral (select id from public.playlists p where
    (nullif(trim(ip.platform_playlist_id),'') is not null and lower(p.platform)=lower(ip.platform) and p.platform_playlist_id=ip.platform_playlist_id)
    or (nullif(trim(ip.playlist_url),'') is not null and regexp_replace(lower(trim(p.playlist_url)), '/+$','')=regexp_replace(lower(trim(ip.playlist_url)), '/+$','')) order by id limit 1) p on true
  join lateral (select id from public.marketing_contacts c where lower(trim(c.email))=lower(trim(i.contact_email)) order by created_at,id limit 1) c on true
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
  or (nullif(trim(ip.playlist_url),'') is not null and regexp_replace(lower(trim(p.playlist_url)), '/+$','')=regexp_replace(lower(trim(ip.playlist_url)), '/+$','')) order by id limit 1) p on true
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
