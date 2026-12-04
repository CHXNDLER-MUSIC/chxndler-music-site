-- Extend the existing contact, playlist and outreach tables into a reusable
-- directory. Existing IDs and histories remain intact.
alter table public.marketing_contacts
  add column if not exists role_title text,
  add column if not exists categories text[] not null default '{}',
  add column if not exists website_url text,
  add column if not exists social_profiles jsonb not null default '{}'::jsonb;

update public.marketing_contacts
set categories = array[ industry_category ]
where cardinality(categories) = 0 and nullif(trim(industry_category), '') is not null;

alter table public.playlists
  add column if not exists platform text,
  add column if not exists submission_method text;
update public.playlists set platform = case when spotify_playlist_id is not null then 'Spotify' else coalesce(platform, 'Other') end where platform is null;

alter table public.sync_ideas
  add column if not exists reference_title text not null default '',
  add column if not exists reference_type text not null default 'Film';
update public.sync_ideas set reference_title = coalesce(nullif(reference_title, ''), nullif(movies, ''), nullif(tv_cartoons, ''), nullif(anime, ''), '') where reference_title = '';
alter table public.sync_ideas drop constraint if exists sync_ideas_song_title_key;
create index if not exists sync_ideas_song_title_idx on public.sync_ideas(song_title);

create table if not exists public.playlist_contacts (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  contact_id uuid not null references public.marketing_contacts(id) on delete cascade,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (playlist_id, contact_id)
);
create unique index if not exists playlist_contacts_one_primary_idx on public.playlist_contacts(playlist_id) where is_primary;
create index if not exists playlist_contacts_contact_idx on public.playlist_contacts(contact_id, playlist_id);

-- Only link legacy curator rows to contacts on an exact normalized email match.
insert into public.playlist_contacts (playlist_id, contact_id, is_primary)
select p.id, c.id, true
from public.playlists p
join public.playlist_curators pc on pc.id = p.curator_id
join lateral (select mc.id from public.marketing_contacts mc where lower(trim(mc.email)) = lower(trim(pc.email)) order by mc.created_at, mc.id limit 1) c on true
where nullif(trim(pc.email), '') is not null
on conflict (playlist_id, contact_id) do nothing;

alter table public.outreach_records
  add column if not exists playlist_id uuid references public.playlists(id) on delete set null,
  add column if not exists sync_idea_id uuid references public.sync_ideas(id) on delete set null,
  add column if not exists target_name text,
  add column if not exists last_contacted_at timestamptz,
  add column if not exists placement_type text,
  add column if not exists legacy_playlist_item_id uuid references public.playlist_opportunity_items(id) on delete set null,
  add column if not exists legacy_sync_opportunity_id uuid references public.sync_opportunities(id) on delete set null,
  add column if not exists sent_recipient_email text,
  add column if not exists sent_email_subject text,
  add column if not exists sent_email_body text;

update public.outreach_records set last_contacted_at = sent_at::timestamptz where last_contacted_at is null and sent_at is not null;

create unique index if not exists outreach_records_legacy_playlist_item_unique
  on public.outreach_records(legacy_playlist_item_id) where legacy_playlist_item_id is not null;
create unique index if not exists outreach_records_legacy_sync_unique
  on public.outreach_records(legacy_sync_opportunity_id) where legacy_sync_opportunity_id is not null;
create unique index if not exists outreach_records_playlist_pitch_unique
  on public.outreach_records(song_id, playlist_id) where category = 'Playlists' and song_id is not null and playlist_id is not null and legacy_playlist_item_id is null;
create unique index if not exists outreach_records_sync_pitch_unique
  on public.outreach_records(song_id, contact_id, lower(trim(coalesce(target_name, ''))))
  where category = 'Sync' and song_id is not null and contact_id is not null and legacy_sync_opportunity_id is null;
create index if not exists outreach_records_playlist_idx on public.outreach_records(playlist_id, updated_at desc) where playlist_id is not null;
create index if not exists outreach_records_sync_idea_idx on public.outreach_records(sync_idea_id) where sync_idea_id is not null;

-- Accept both canonical and preserved legacy values before data backfill.
alter table public.outreach_records drop constraint if exists outreach_records_status_check;
alter table public.outreach_records add constraint outreach_records_status_check
  check (status is null or status in ('Planned','Sent','Contacted','In Discussion','In Conversation','Accepted','Completed','Declined','Closed','Interested','Won','Not interested','Follow-up'));

alter table public.outreach_communications
  add column if not exists recipient_email text,
  add column if not exists subject text,
  add column if not exists message text;

-- Backfill one shared playlist pitch per legacy playlist opportunity item.
-- This keeps multi-playlist parents and their existing invitations untouched.
insert into public.outreach_records (
  category, record_type, song_id, song_title, playlist_id, contact_id,
  playlist_name, platform, link, contact_name, contact_email, email_subject,
  pitch, status, sent_at, follow_up_at, legacy_playlist_item_id, created_at, updated_at
)
select 'Playlists', 'opportunity', po.song_id,
  (select s.title from public.songs s where s.id = po.song_id),
  item.playlist_id, coalesce(pc.contact_id, (select mc.id from public.marketing_contacts mc where lower(trim(mc.email)) = lower(trim(curator.email)) and nullif(trim(curator.email), '') is not null order by mc.created_at, mc.id limit 1)),
  pl.playlist_name, coalesce(pl.platform, case when pl.spotify_playlist_id is not null then 'Spotify' else null end),
  pl.playlist_url, curator.full_name, curator.email, po.email_subject, po.email_pitch,
  case po.status when 'Suggested' then 'Planned' when 'Draft Ready' then 'Planned' when 'Replied' then 'In Discussion' when 'Placed' then 'Completed' else po.status end,
  case when po.status in ('Sent','Replied','Placed') then po.last_contacted_at::date else null end,
  po.follow_up_at, item.id, po.created_at, po.updated_at
from public.playlist_opportunity_items item
join public.playlist_opportunities po on po.id = item.opportunity_id
join public.playlists pl on pl.id = item.playlist_id
left join public.playlist_curators curator on curator.id = po.curator_id
left join public.playlist_contacts pc on pc.playlist_id = pl.id and pc.is_primary
where not exists (select 1 from public.outreach_records existing where existing.legacy_playlist_item_id = item.id);

-- Preserve sync prospect IDs while exposing sync pitches through the same
-- opportunity editor, communication table and status lifecycle.
insert into public.outreach_records (
  category, record_type, song_id, song_title, contact_id, opportunity_url,
  project_type, target_name, contact_name, organization, contact_email,
  status, sent_at, follow_up_at, notes, legacy_sync_opportunity_id, created_at, updated_at
)
select 'Sync', 'opportunity', so.song_id,
  (select s.title from public.songs s where s.id = so.song_id), so.contact_id,
  so.opportunity_url, so.media_type, so.project_name, so.contact_name,
  so.organization, so.contact_email,
  case so.status when 'Researching' then 'Planned' when 'Ready to Pitch' then 'Planned' when 'Submitted' then 'Sent' when 'Passed' then 'Declined' when 'Licensed' then 'Completed' else so.status end,
  so.submitted_at, so.follow_up_at, so.notes, so.id, so.created_at, so.updated_at
from public.sync_opportunities so
where not exists (select 1 from public.outreach_records existing where existing.legacy_sync_opportunity_id = so.id);

-- Preserve recipient-facing playlist links and their engagement on the shared
-- opportunity when the old opportunity has exactly one playlist target.
update public.playlist_invitations invite
set outreach_record_id = record.id
from public.playlist_opportunities old
join public.playlist_opportunity_items item on item.opportunity_id = old.id
join public.outreach_records record on record.legacy_playlist_item_id = item.id
where invite.opportunity_id = old.id
  and invite.outreach_record_id is null
  and (select count(*) from public.playlist_opportunity_items all_items where all_items.opportunity_id = old.id) = 1;

update public.playlist_outreach_activity activity
set outreach_record_id = record.id
from public.playlist_opportunities old
join public.playlist_opportunity_items item on item.opportunity_id = old.id
join public.outreach_records record on record.legacy_playlist_item_id = item.id
where activity.opportunity_id = old.id
  and activity.outreach_record_id is null
  and (select count(*) from public.playlist_opportunity_items all_items where all_items.opportunity_id = old.id) = 1;

do $$ declare table_name text; begin
  foreach table_name in array array['playlist_contacts'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, authenticated', table_name);
    execute format('grant all on public.%I to service_role', table_name);
  end loop;
end $$;
