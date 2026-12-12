-- Spotify Canvas creation is an Admin task for every song.
update public.admin_tasks
set task_category = 'admin', updated_at = now()
where song_id is not null
  and title ilike 'Create Spotify Canvas%'
  and task_category is distinct from 'admin';

create or replace function public.set_song_spotify_canvas_task_category()
returns trigger
language plpgsql
as $$
begin
  if new.song_id is not null and new.title ilike 'Create Spotify Canvas%' then
    new.task_category := 'admin';
  end if;
  return new;
end;
$$;

drop trigger if exists set_song_spotify_canvas_task_category on public.admin_tasks;
create trigger set_song_spotify_canvas_task_category
before insert or update of song_id, title, task_category
on public.admin_tasks
for each row execute function public.set_song_spotify_canvas_task_category();
