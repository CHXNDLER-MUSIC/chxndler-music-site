-- Schedule every linked song task from its song's release date. Preserve
-- manually edited dates; automatically managed dates move with the release.
create or replace function public.song_task_release_offset(task_row public.admin_tasks)
returns integer
language sql
immutable
as $$
  select case
    when task_row.song_workflow_key = 'instrumental' or task_row.title ilike '%instrumental%' then 28
    when task_row.song_workflow_key = 'lyrics' or task_row.title ilike 'write lyrics%' or task_row.title ilike 'finish lyrics%' then 21
    when task_row.song_workflow_key = 'recorded' or task_row.title ilike 'record vocals%' or task_row.title ilike 'record lyrics%' then 14
    when task_row.song_workflow_key = 'mixed' or task_row.title ilike 'mix%' then 7
    when task_row.song_workflow_key = 'cover_art' or task_row.title ilike 'make cover art%' or task_row.title ilike 'create cover art%' then 21
    when task_row.song_workflow_key = 'canvas' or task_row.title ilike '%canvas%' then 14
    when task_row.song_workflow_key = 'sky' or task_row.title ilike '%sky%' then 10
    when task_row.song_workflow_key = 'card' or task_row.title ilike '%chxndler card%' then 7
    when task_row.song_workflow_key = 'music_video' or task_row.title ilike '%music video%' then 7
    when task_row.song_workflow_key = 'distribution' or task_row.title ilike '%distrokid%' then 1
    when task_row.title ilike '%layback%' then 14
    when task_row.title ilike '%video after recording%' then 7
    when task_row.title ilike '%shorts%' then 2
    when task_row.parent_task_id is not null then 14
    else 7
  end;
$$;

-- Backfill all tasks with a linked song and a release date. A null due date is
-- considered auto-managed; dates marked manual are left untouched.
update public.admin_tasks task
set due_at = song.release_date - public.song_task_release_offset(task),
    updated_at = now()
from public.songs song
where task.song_id = song.id
  and task.due_at_is_manual = false
  and song.release_date is not null;

create or replace function public.sync_song_task_release_schedule()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and old.release_date is not distinct from new.release_date then
    return new;
  end if;
  update public.admin_tasks task
  set due_at = case
        when new.release_date is null then null
        else new.release_date - public.song_task_release_offset(task)
      end,
      updated_at = now()
  where task.song_id = new.id
    and task.due_at_is_manual = false;
  return new;
end;
$$;

create or replace function public.assign_song_task_release_date()
returns trigger
language plpgsql
as $$
declare
  song_release_date date;
begin
  if new.song_id is null or new.due_at_is_manual then return new; end if;
  select release_date into song_release_date from public.songs where id = new.song_id;
  if not found then return new; end if;
  new.due_at := case
    when song_release_date is null then null
    else song_release_date - public.song_task_release_offset(new)
  end;
  return new;
end;
$$;

drop trigger if exists assign_song_task_release_date on public.admin_tasks;
create trigger assign_song_task_release_date
before insert or update of song_id, title, song_workflow_key, due_at_is_manual on public.admin_tasks
for each row execute function public.assign_song_task_release_date();

drop trigger if exists sync_song_task_release_schedule on public.songs;
create trigger sync_song_task_release_schedule
after insert or update of release_date on public.songs
for each row execute function public.sync_song_task_release_schedule();

revoke all on function public.song_task_release_offset(public.admin_tasks) from public, anon, authenticated;
revoke all on function public.sync_song_task_release_schedule() from public, anon, authenticated;
revoke all on function public.assign_song_task_release_date() from public, anon, authenticated;
