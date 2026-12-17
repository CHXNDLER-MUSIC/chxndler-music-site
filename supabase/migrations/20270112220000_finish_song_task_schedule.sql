-- Run after 20270112190000. That migration adds the CHXNDLER Card functions but
-- also replaces the release scheduler with an older version, so restore the
-- one from 20270112200000 here. Layback is production work, not music video.
begin;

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
