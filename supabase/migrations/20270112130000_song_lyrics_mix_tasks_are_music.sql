-- Keep song recording and mixing work in the Music task category.
update public.admin_tasks
set task_category = 'music', updated_at = now()
where song_id is not null
  and (
    title ilike 'Record lyrics%'
    or title ilike 'Mix %'
  )
  and task_category is distinct from 'music';

create or replace function public.set_song_lyrics_mix_task_category()
returns trigger
language plpgsql
as $$
begin
  if new.song_id is not null
     and (new.title ilike 'Record lyrics%' or new.title ilike 'Mix %') then
    new.task_category := 'music';
  end if;
  return new;
end;
$$;

drop trigger if exists set_song_lyrics_mix_task_category on public.admin_tasks;
create trigger set_song_lyrics_mix_task_category
before insert or update of song_id, title, task_category
on public.admin_tasks
for each row execute function public.set_song_lyrics_mix_task_category();
