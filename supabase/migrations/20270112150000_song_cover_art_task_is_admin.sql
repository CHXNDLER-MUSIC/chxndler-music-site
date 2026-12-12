-- Assign the song-level cover art task to Admin while preserving Editing on
-- its artwork and animation subtasks.
update public.admin_tasks
set task_category = 'admin', updated_at = now()
where song_id is not null
  and title ilike 'Make cover art%'
  and task_category is distinct from 'admin';

create or replace function public.set_song_cover_art_task_category()
returns trigger
language plpgsql
as $$
begin
  if new.song_id is not null and new.title ilike 'Make cover art%' then
    new.task_category := 'admin';
  end if;
  return new;
end;
$$;

drop trigger if exists set_song_cover_art_task_category on public.admin_tasks;
create trigger set_song_cover_art_task_category
before insert or update of song_id, title, task_category
on public.admin_tasks
for each row execute function public.set_song_cover_art_task_category();
