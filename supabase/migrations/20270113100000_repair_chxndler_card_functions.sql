-- Repair: adding a song fails with
--   "function public.sync_chxndler_card_dates(uuid) does not exist".
-- The live release scheduler (from 20270112200000) calls the CHXNDLER Card
-- functions, but 20270112190000, which creates them, is not in the database.
-- This file applies 20270112190000 safely (create or replace, drop trigger
-- if exists), skipping its older copy of sync_song_task_release_schedule.
-- It then applies 20270112220000, which restores the current scheduler.
-- Safe to re-run.
begin;

create or replace function public.is_song_sky_schedule_task(task public.admin_tasks)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(task.song_workflow_key = 'sky', false)
    or task.title ~* '^(animate horizontal cover art for sky|create sky)( |$)';
$$;

create or replace function public.seed_chxndler_card_steps(card_task public.admin_tasks)
returns void
language sql
set search_path = ''
as $$
  insert into public.admin_tasks (
    business_area, song_id, parent_task_id, title, task_category, task_subcategory,
    song_workflow_key, workflow_order, status
  )
  select card_task.business_area, card_task.song_id, card_task.id, step.title,
         'admin', 'card', step.workflow_key, step.sort_order,
         case when card_task.status = 'done' then 'done' else 'todo' end
  from (values
    ('Create card cover art', 'card_step_cover_art', 91),
    ('Create 1 liner + 2 powers', 'card_step_copy', 92),
    ('Finalize CHXNDLER card design', 'card_step_design', 93),
    ('Print CHXNDLER card', 'card_step_print', 94)
  ) as step(title, workflow_key, sort_order)
  on conflict (song_id, title) where song_id is not null
  do update set parent_task_id = excluded.parent_task_id,
                song_workflow_key = excluded.song_workflow_key,
                workflow_order = excluded.workflow_order;
$$;

create or replace function public.sync_chxndler_card_dates(target_song_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  sky_due_at date;
begin
  select sky.due_at
  into sky_due_at
  from public.admin_tasks sky
  where sky.song_id = target_song_id and sky.content_item_id is null
    and public.is_song_sky_schedule_task(sky)
  order by case
      when sky.title ~* '^(animate horizontal cover art for sky|create sky background)( |$)' then 0
      when sky.song_workflow_key = 'sky' then 1
      else 2
    end, sky.created_at desc, sky.id
  limit 1;

  update public.admin_tasks card
  set due_at = sky_due_at + 1, updated_at = now()
  where card.song_id = target_song_id and card.content_item_id is null
    and (card.song_workflow_key = 'card' or card.title ~* '^create chxndler card( |$)')
    and not card.due_at_is_manual and card.due_at is distinct from sky_due_at + 1;

  update public.admin_tasks step
  set due_at = card.due_at, updated_at = now()
  from public.admin_tasks card
  where step.song_id = target_song_id and step.parent_task_id = card.id
    and step.song_workflow_key in ('card_step_cover_art', 'card_step_copy', 'card_step_design', 'card_step_print')
    and not step.due_at_is_manual and step.due_at is distinct from card.due_at;
end;
$$;

create or replace function public.refresh_chxndler_card_schedule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.song_id is null or new.content_item_id is not null then return new; end if;

  if new.song_workflow_key = 'card' or new.title ~* '^create chxndler card( |$)' then
    if tg_op = 'INSERT' then
      perform public.seed_chxndler_card_steps(new);
    elsif old.due_at_is_manual is not distinct from new.due_at_is_manual and not new.due_at_is_manual then
      return new;
    end if;
    perform public.sync_chxndler_card_dates(new.song_id);
  elsif public.is_song_sky_schedule_task(new) then
    perform public.sync_chxndler_card_dates(new.song_id);
  end if;

  return new;
end;
$$;

drop trigger if exists refresh_chxndler_card_schedule on public.admin_tasks;
create trigger refresh_chxndler_card_schedule
after insert or update of due_at, due_at_is_manual, song_workflow_key
on public.admin_tasks
for each row execute function public.refresh_chxndler_card_schedule();


create or replace function public.assign_song_task_release_date()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  song_release_date date;
begin
  if new.song_id is null or new.due_at_is_manual
    or new.song_workflow_key in ('card', 'card_step_cover_art', 'card_step_copy', 'card_step_design', 'card_step_print')
    or new.title ~* '^create chxndler card( |$)' then
    return new;
  end if;
  select release_date into song_release_date from public.songs where id = new.song_id;
  if found then
    new.due_at := song_release_date - case
      when public.is_song_sky_schedule_task(new) then 14
      else public.song_task_release_offset(new)
    end;
  end if;
  return new;
end;
$$;


update public.admin_tasks sky
set due_at = song.release_date - 14, updated_at = now()
from public.songs song
where sky.song_id = song.id and sky.content_item_id is null
  and public.is_song_sky_schedule_task(sky) and not sky.due_at_is_manual
  and sky.due_at is distinct from song.release_date - 14;

do $$
declare
  card_task public.admin_tasks;
begin
  for card_task in
    select distinct on (song_id) *
    from public.admin_tasks
    where song_id is not null and content_item_id is null
      and (song_workflow_key = 'card' or title ~* '^create chxndler card( |$)')
    order by song_id, (song_workflow_key = 'card') desc nulls last, created_at desc, id
  loop
    perform public.seed_chxndler_card_steps(card_task);
    perform public.sync_chxndler_card_dates(card_task.song_id);
  end loop;
end;
$$;

revoke all on function public.seed_chxndler_card_steps(public.admin_tasks) from public, anon, authenticated;
revoke all on function public.sync_chxndler_card_dates(uuid) from public, anon, authenticated;
revoke all on function public.refresh_chxndler_card_schedule() from public, anon, authenticated;
grant execute on function public.song_task_release_offset(public.admin_tasks),
  public.seed_chxndler_card_steps(public.admin_tasks), public.sync_chxndler_card_dates(uuid)
to service_role;

-- From 20270112220000_finish_song_task_schedule.sql
create or replace function public.infer_song_task_subcategory(task_title text, workflow_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when workflow_key like 'card_step_%' then 'card'
    when workflow_key in ('cover_art', 'card', 'sky', 'canvas', 'music_video', 'distribution') then workflow_key
    when workflow_key in ('instrumental', 'lyrics', 'recorded', 'mix', 'mixed') then 'production'
    when task_title ~* '^(create spotify canvas|animate vertical cover art)( |$)' then 'canvas'
    when task_title ~* '^(create sky|animate horizontal cover art for sky)( |$)' then 'sky'
    when task_title ~* '^(make|create|animate) ((square|vertical|horizontal) )?cover art( |$)' then 'cover_art'
    when task_title ~* '^create chxndler card( |$)' then 'card'
    when task_title ~* '^((create|edit( full)?) music video|edit video after recording)( |$)' then 'music_video'
    when task_title ~* '^(finish|complete) instrumental( |$)' then 'production'
    when task_title ~* '^(write|finish|complete) lyrics( |$)' then 'production'
    when task_title ~* '^(record (vocals|lyrics)|(finish|complete) vocals)( |$)' then 'production'
    when task_title ~* '^(((finish|complete) )?mix|make song layback)( |$)' then 'production'
    when task_title ~* '^submit to distrokid( |$)' then 'distribution'
  end;
$$;

create or replace function public.sync_song_task_release_schedule()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and old.release_date is not distinct from new.release_date then
    return new;
  end if;
  update public.admin_tasks task
  set due_at = new.release_date - public.song_task_release_offset(task), updated_at = now()
  where task.song_id = new.id and not task.due_at_is_manual
    and coalesce(task.song_workflow_key, '') not in ('card', 'card_step_cover_art', 'card_step_copy', 'card_step_design', 'card_step_print')
    and task.title !~* '^(create chxndler card|create sky|create spotify canvas|make song layback)( |$)';
  perform public.sync_linked_song_task_dates(new.id);
  perform public.sync_chxndler_card_dates(new.id);
  return new;
end;
$$;

update public.admin_tasks
set task_subcategory = 'production', updated_at = now()
where song_id is not null and content_item_id is null
  and title ~* '^make song layback( |$)' and task_subcategory = 'music_video';

-- Relink Canvas, Sky and layback first, because card dates follow Sky.
select public.sync_linked_song_task_dates(id) from public.songs where slug is not null;
select public.sync_chxndler_card_dates(id) from public.songs where slug is not null;

commit;
