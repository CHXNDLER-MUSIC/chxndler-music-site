-- Cover art creation and animation subtasks are Admin tasks for every song.
update public.admin_tasks
set task_category = 'admin', updated_at = now()
where song_id is not null
  and (
    title ilike 'Create % cover art%'
    or title ilike 'Animate % cover art%'
  )
  and task_category is distinct from 'admin';

create or replace function public.set_song_cover_art_subtask_category()
returns trigger
language plpgsql
as $$
begin
  if new.song_id is not null
     and (new.title ilike 'Create % cover art%' or new.title ilike 'Animate % cover art%') then
    new.task_category := 'admin';
  end if;
  return new;
end;
$$;

drop trigger if exists set_song_cover_art_subtask_category on public.admin_tasks;
create trigger set_song_cover_art_subtask_category
before insert or update of song_id, title, task_category
on public.admin_tasks
for each row execute function public.set_song_cover_art_subtask_category();
