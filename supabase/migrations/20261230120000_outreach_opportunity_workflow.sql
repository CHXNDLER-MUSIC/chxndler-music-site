-- Extend the existing outreach and private playlist invitation infrastructure
-- to support secure invitations for every outreach opportunity.
alter table public.outreach_records
  add column if not exists follow_up_subject text,
  add column if not exists follow_up_message text;

-- Preserve legacy status meaning in the existing communication history before
-- mapping records to the streamlined statuses.
insert into public.outreach_communications (outreach_record_id, channel, occurred_at, summary)
select id, 'note', coalesce(updated_at, now()), 'Legacy outreach status: ' || status
from public.outreach_records
where status in ('Interested', 'Won', 'Sent', 'Follow-up', 'Not interested')
  and not exists (
    select 1 from public.outreach_communications c
    where c.outreach_record_id = outreach_records.id
      and c.channel = 'note'
      and c.summary = 'Legacy outreach status: ' || outreach_records.status
  );

insert into public.outreach_communications (outreach_record_id, channel, occurred_at, summary)
select id, 'note', coalesce(updated_at, now()), 'Legacy outcome: ' || result
from public.outreach_records
where nullif(trim(result), '') is not null
  and not exists (
    select 1 from public.outreach_communications c
    where c.outreach_record_id = outreach_records.id
      and c.channel = 'note'
      and c.summary = 'Legacy outcome: ' || outreach_records.result
  );

update public.outreach_records
set notes = concat_ws(E'\n\n', nullif(trim(notes), ''), 'Previous outcome: ' || trim(result))
where nullif(trim(result), '') is not null
  and coalesce(notes, '') not ilike '%' || trim(result) || '%';

update public.outreach_records set status = case status
  when 'Interested' then 'In Conversation'
  when 'Won' then 'Completed'
  when 'Sent' then 'Contacted'
  when 'Follow-up' then 'Contacted'
  when 'Not interested' then 'Declined'
  else status end
where status in ('Interested', 'Won', 'Sent', 'Follow-up', 'Not interested');

alter table public.outreach_records drop constraint if exists outreach_records_status_check;
alter table public.outreach_records add constraint outreach_records_status_check
  check (status is null or status in ('Planned','Contacted','In Conversation','Accepted','Completed','Declined','Closed'));

update public.outreach_records set category = case category
  when 'Blogs & Press' then 'Press'
  when 'Sync Pitching' then 'Sync'
  when 'Brands & Businesses' then 'Brands'
  when 'PLAYLIST' then 'Playlists'
  when 'PLAYLISTS' then 'Playlists'
  else category end
where category in ('Blogs & Press','Sync Pitching','Brands & Businesses','Record Labels','PLAYLIST','PLAYLISTS');

-- This specific existing record is known to be an influencer opportunity.
update public.outreach_records
set category = 'Influencers', updated_at = now()
where lower(coalesce(playlist_name, '')) = 'naenae twins'
   or lower(coalesce(contact_name, '')) = 'naenae twins'
   or lower(coalesce(organization, '')) = 'naenae twins';

-- Keep playlist invitations usable by playlist_opportunities while allowing
-- them to belong to an outreach_records row as well.
alter table public.playlist_invitations
  alter column opportunity_id drop not null,
  add column if not exists outreach_record_id uuid references public.outreach_records(id) on delete cascade;
alter table public.playlist_invitations drop constraint if exists playlist_invitations_opportunity_owner_check;
alter table public.playlist_invitations add constraint playlist_invitations_opportunity_owner_check
  check (opportunity_id is not null or outreach_record_id is not null);
create index if not exists playlist_invitations_outreach_record_idx
  on public.playlist_invitations(outreach_record_id, created_at desc);
create unique index if not exists playlist_invitations_active_outreach_unique
  on public.playlist_invitations(outreach_record_id) where outreach_record_id is not null and status = 'active';

alter table public.playlist_outreach_activity
  alter column opportunity_id drop not null,
  add column if not exists outreach_record_id uuid references public.outreach_records(id) on delete cascade;
alter table public.playlist_outreach_activity drop constraint if exists playlist_outreach_activity_owner_check;
alter table public.playlist_outreach_activity add constraint playlist_outreach_activity_owner_check
  check (opportunity_id is not null or outreach_record_id is not null);
create index if not exists playlist_outreach_activity_outreach_record_idx
  on public.playlist_outreach_activity(outreach_record_id, happened_at desc);
