-- Use the existing outreach_records table as the shared playlist and sync
-- worklist. This preserves old pitches, invitations, research, and activity.
alter table public.outreach_records
  add column if not exists send_lock_token uuid,
  add column if not exists send_lock_expires_at timestamptz,
  add column if not exists sent_provider_message_id text;

-- Keep historic status values valid for non-playlist outreach and legacy rows.
alter table public.outreach_records drop constraint if exists outreach_records_status_check;
alter table public.outreach_records add constraint outreach_records_status_check
  check (status is null or status in (
    'Suggested','Sent','Replied','Accepted','Placed','Declined',
    'Planned','Contacted','In Discussion','In Conversation','Completed','Closed',
    'Interested','Won','Not interested','Follow-up','Draft Ready',
    'Researching','Ready to Pitch','Submitted','Passed','Licensed'
  ));

-- Map old playlist lifecycle values into the simplified playlist worklist.
-- Original sends and messages remain in sent_at, sent_email_* and communications.
update public.outreach_records
set status = case
  when status in ('Sent','Contacted','Follow-up') or sent_at is not null then 'Sent'
  when status in ('In Discussion','In Conversation','Interested') then 'Replied'
  when status = 'Accepted' then 'Accepted'
  when status in ('Completed','Won','Placed') then 'Placed'
  when status in ('Declined','Not interested','Closed') then 'Declined'
  else 'Suggested'
end,
updated_at = now()
where lower(coalesce(category, '')) in ('playlists','playlist')
  and record_type = 'opportunity'
  and (status is null or status not in ('Suggested','Sent','Replied','Accepted','Placed','Declined'));

-- A contact without a playlist may be assigned to a song once as a general
-- curator/submission target. Existing playlist targets keep their existing
-- (song_id, playlist_id) unique index from the directory migration.
create unique index if not exists outreach_records_general_playlist_target_unique
  on public.outreach_records(song_id, contact_id)
  where category = 'Playlists'
    and record_type = 'opportunity'
    and song_id is not null
    and contact_id is not null
    and playlist_id is null
    and legacy_playlist_item_id is null;

create index if not exists outreach_records_playlist_worklist_idx
  on public.outreach_records(song_id, status, updated_at desc)
  where category = 'Playlists' and record_type = 'opportunity';

-- The original curator seed used job titles in playlist_name and stored the
-- actual curator in the same row. Promote only those contact details into the
-- central Contacts table when there is one unambiguous email and no matching
-- contact already exists. Keep the title as a role; do not invent playlists.
insert into public.marketing_contacts (
  first_name, last_name, email, venue, role_title, relationship,
  industry_category, categories, website_url, note
)
select
  nullif(trim(r.first_name), ''), nullif(trim(r.last_name), ''),
  lower(trim(r.email)), nullif(trim(r.platform), ''),
  nullif(trim(r.playlist_name), ''), nullif(trim(r.playlist_name), ''),
  'Playlist', array['Playlist']::text[], nullif(trim(r.linkedin_url), ''),
  'Imported from the legacy curator directory. The old playlist_name value was a job title, not a verified playlist.'
from public.outreach_records r
where upper(coalesce(r.category, '')) in ('PLAYLIST', 'PLAYLISTS')
  and r.song_id is null
  and nullif(trim(r.linkedin_url), '') is not null
  and trim(coalesce(r.email, '')) ~* '^[^,;[:space:]@]+@[^,;[:space:]@]+\.[^,;[:space:]@]+$'
  and not exists (
    select 1 from public.marketing_contacts c
    where lower(trim(coalesce(c.email, ''))) = lower(trim(r.email))
  );

-- If a matching contact already existed, enrich only blank reusable fields and
-- add the Playlist tag. Then remove these seed-only directory rows from the
-- outreach worklist by classifying them as contacts; the original rows remain.
update public.marketing_contacts c
set categories = case when 'Playlist' = any(coalesce(c.categories, '{}'::text[]))
    then coalesce(c.categories, '{}'::text[])
    else array_append(coalesce(c.categories, '{}'::text[]), 'Playlist') end,
    role_title = coalesce(nullif(trim(c.role_title), ''), nullif(trim(r.playlist_name), '')),
    venue = coalesce(nullif(trim(c.venue), ''), nullif(trim(r.platform), '')),
    website_url = coalesce(nullif(trim(c.website_url), ''), nullif(trim(r.linkedin_url), '')),
    updated_at = now()
from public.outreach_records r
where upper(coalesce(r.category, '')) in ('PLAYLIST', 'PLAYLISTS')
  and r.song_id is null
  and nullif(trim(r.linkedin_url), '') is not null
  and trim(coalesce(r.email, '')) ~* '^[^,;[:space:]@]+@[^,;[:space:]@]+\.[^,;[:space:]@]+$'
  and lower(trim(coalesce(c.email, ''))) = lower(trim(r.email));

update public.outreach_records r
set record_type = 'prospect', updated_at = now()
where upper(coalesce(r.category, '')) in ('PLAYLIST', 'PLAYLISTS')
  and r.song_id is null
  and nullif(trim(r.linkedin_url), '') is not null
  and trim(coalesce(r.email, '')) ~* '^[^,;[:space:]@]+@[^,;[:space:]@]+\.[^,;[:space:]@]+$';

-- Keep incomplete historical rows visible for data review without fabricating
-- their missing song/contact/playlist relationships.
create or replace view public.playlist_outreach_review_queue as
select id, song_id, song_title, contact_id, contact_name, contact_email,
       playlist_id, playlist_name, target_name, status, sent_at, created_at
from public.outreach_records
where lower(coalesce(category, '')) in ('playlist', 'playlists')
  and record_type = 'opportunity'
  and (song_id is null or (contact_id is null and playlist_id is null));

-- Example bulk assignment: assign an existing Playlist-tagged contact and one
-- of their linked playlists to a song. Re-running this is safe and creates no
-- duplicate pitch. Change the song title, email, and playlist name as needed.
--
-- insert into public.outreach_records (
--   category, record_type, song_id, song_title, contact_id, playlist_id,
--   contact_name, contact_email, organization, playlist_name, platform, link,
--   status, pitch, email_subject, created_at, updated_at
-- )
-- select
--   'Playlists', 'opportunity', s.id, s.title, c.id, p.id,
--   concat_ws(' ', c.first_name, c.last_name), c.email, c.venue,
--   p.playlist_name, p.platform, p.playlist_url,
--   'Suggested', '', '', now(), now()
-- from public.songs s
-- join public.marketing_contacts c on lower(trim(c.email)) = lower(trim('curator@example.com'))
-- join public.playlist_contacts pc on pc.contact_id = c.id
-- join public.playlists p on p.id = pc.playlist_id
-- where s.title = 'OCEAN GIRL'
--   and p.playlist_name = 'Curator Playlist'
--   and exists (
--     select 1
--     from unnest(coalesce(c.categories, '{}'::text[]) || array[coalesce(c.industry_category, '')]) tag
--     where lower(trim(tag)) = 'playlist'
--   )
-- on conflict (song_id, playlist_id)
--   where category = 'Playlists'
--     and song_id is not null
--     and playlist_id is not null
--     and legacy_playlist_item_id is null
-- do nothing;
