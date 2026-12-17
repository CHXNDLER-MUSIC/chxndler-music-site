begin;

-- Keep a single task for each artwork deliverable in both song seed triggers.
create or replace function public.sync_song_workflow_tasks()
returns trigger
language plpgsql
as $$
declare
  stage jsonb := coalesce(new.production_stages, '{}'::jsonb);
  task record;
begin
  if new.slug is null then return new; end if;
  for task in select * from (values
    ('Write lyrics ' || new.title, coalesce((stage->>'lyrics')::boolean, false) or coalesce((stage->>'write')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'lyrics' is distinct from stage->>'lyrics' or old.production_stages->>'write' is distinct from stage->>'write'),
    ('Record lyrics ' || new.title, coalesce((stage->>'recorded')::boolean, false) or coalesce((stage->>'record')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'recorded' is distinct from stage->>'recorded' or old.production_stages->>'record' is distinct from stage->>'record'),
    ('Mix ' || new.title, coalesce((stage->>'mixed')::boolean, false) or coalesce((stage->>'mix')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'mixed' is distinct from stage->>'mixed' or old.production_stages->>'mix' is distinct from stage->>'mix'),
    ('Create Spotify Canvas ' || new.title, coalesce((stage->>'spotify_canvas')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'spotify_canvas' is distinct from stage->>'spotify_canvas'),
    ('Create Sky ' || new.title, coalesce((stage->>'sky')::boolean, false) or nullif(new.sky_video_url, '') is not null, tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'sky' is distinct from stage->>'sky' or old.sky_video_url is distinct from new.sky_video_url),
    ('Create CHXNDLER Card ' || new.title, coalesce((stage->>'chxndler_card')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'chxndler_card' is distinct from stage->>'chxndler_card'),
    ('Create Music Video ' || new.title, coalesce((stage->>'music_video_released')::boolean, false) or coalesce((stage->>'music_video')::boolean, false) or nullif(new.youtube_music_video_url, '') is not null or exists (select 1 from public.music_video_projects project where project.song_id = new.id and (project.project_type is null or project.project_type = 'primary')), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'music_video_released' is distinct from stage->>'music_video_released' or old.production_stages->>'music_video' is distinct from stage->>'music_video' or old.youtube_music_video_url is distinct from new.youtube_music_video_url)
  ) as tasks(title, complete, sync_status)
  loop
    if task.complete then
      update public.admin_tasks set status = 'done', updated_at = now()
      where song_id = new.id and title = task.title and status <> 'done';
    elsif task.sync_status then
      insert into public.admin_tasks (business_area, song_id, title, description, status)
      values ('unreleased_song', new.id, task.title, 'Generated from this song’s workflow status.', 'todo')
      on conflict (song_id, title) where song_id is not null
      do update set status = case when public.admin_tasks.status = 'done' then 'todo' else public.admin_tasks.status end, updated_at = now();
    else
      insert into public.admin_tasks (business_area, song_id, title, description, status)
      values ('unreleased_song', new.id, task.title, 'Generated from this song’s workflow status.', 'todo')
      on conflict (song_id, title) where song_id is not null do nothing;
    end if;
  end loop;
  return new;
end;
$$;

create or replace function public.seed_song_schedule_tasks()
returns trigger
language plpgsql
as $$
declare
  task record;
  parent_id uuid;
  stage jsonb := coalesce(new.production_stages, '{}'::jsonb);
begin
  if new.slug is null then return new; end if;
  for task in select * from (values
    ('Write lyrics ' || new.title, 'music', coalesce((stage->>'lyrics')::boolean, false) or coalesce((stage->>'write')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'lyrics' is distinct from stage->>'lyrics' or old.production_stages->>'write' is distinct from stage->>'write'),
    ('Record vocals ' || new.title, 'music', coalesce((stage->>'recorded')::boolean, false) or coalesce((stage->>'record')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'recorded' is distinct from stage->>'recorded' or old.production_stages->>'record' is distinct from stage->>'record'),
    (coalesce((
      select title from public.admin_tasks where song_id = new.id and song_workflow_key = 'mixed'
      order by (title = 'Mix ' || new.title) desc, created_at, id
      limit 1
    ), 'Mix ' || new.title), 'music', coalesce((stage->>'mixed')::boolean, false) or coalesce((stage->>'mix')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'mixed' is distinct from stage->>'mixed' or old.production_stages->>'mix' is distinct from stage->>'mix'),
    ('Make cover art ' || new.title, 'editing', false, tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug),
    ('Create Spotify Canvas ' || new.title, 'editing', coalesce((stage->>'spotify_canvas')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'spotify_canvas' is distinct from stage->>'spotify_canvas'),
    ('Create Sky ' || new.title, 'editing', coalesce((stage->>'sky')::boolean, false) or nullif(new.sky_video_url, '') is not null, tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'sky' is distinct from stage->>'sky' or old.sky_video_url is distinct from new.sky_video_url),
    ('Create CHXNDLER Card ' || new.title, 'admin', coalesce((stage->>'chxndler_card')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'chxndler_card' is distinct from stage->>'chxndler_card'),
    ('Create Music Video ' || new.title, 'editing', coalesce((stage->>'music_video_released')::boolean, false) or coalesce((stage->>'music_video')::boolean, false) or nullif(new.youtube_music_video_url, '') is not null or exists (select 1 from public.music_video_projects project where project.song_id = new.id and (project.project_type is null or project.project_type = 'primary')), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'music_video_released' is distinct from stage->>'music_video_released' or old.production_stages->>'music_video' is distinct from stage->>'music_video' or old.youtube_music_video_url is distinct from new.youtube_music_video_url),
    ('Make song layback ' || new.title, 'music', false, tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug),
    ('Edit video after recording ' || new.title, 'editing', false, tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug),
    ('Edit full music video ' || new.title, 'editing', false, tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug),
    ('Edit music video shorts ' || new.title, 'editing', false, tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug)
  ) as x(title, category, complete, sync_status)
  loop
    if task.sync_status then
      insert into public.admin_tasks (business_area, song_id, title, description, task_category, status)
      values ('unreleased_song', new.id, task.title, 'Part of this song’s master schedule.', task.category, case when task.complete then 'done' else 'todo' end)
      on conflict (song_id, title) where song_id is not null do update
        set task_category = excluded.task_category,
            status = case when task.complete then 'done' when public.admin_tasks.status = 'done' and task.title like 'Create %' then 'todo' else public.admin_tasks.status end,
            updated_at = now();
    else
      insert into public.admin_tasks (business_area, song_id, title, description, task_category, status)
      values ('unreleased_song', new.id, task.title, 'Part of this song’s master schedule.', task.category, case when task.complete then 'done' else 'todo' end)
      on conflict (song_id, title) where song_id is not null do nothing;
    end if;
  end loop;
  select id into parent_id from public.admin_tasks where song_id = new.id and title = 'Make cover art ' || new.title;
  insert into public.admin_tasks (business_area, song_id, title, description, task_category, parent_task_id)
  values
    ('unreleased_song', new.id, 'Create vertical cover art image', 'Prepare the vertical artwork for Canvas and short-form use.', 'editing', parent_id),
    ('unreleased_song', new.id, 'Create horizontal cover art image', 'Prepare the horizontal artwork for the song visual.', 'editing', parent_id)
  on conflict (song_id, title) where song_id is not null do update set parent_task_id = excluded.parent_task_id, task_category = excluded.task_category;

  insert into public.admin_tasks (business_area, song_id, title, description, task_category, parent_task_id, workflow_order)
  values ('unreleased_song', new.id, 'Make square cover art', 'Prepare the square release artwork.', 'admin', parent_id, 6)
  on conflict (song_id, title) where song_id is not null do update set parent_task_id = excluded.parent_task_id;

  update public.admin_tasks artwork_task
  set parent_task_id = parent_id, song_workflow_key = asset.key, workflow_order = asset.position, task_category = 'admin',
      task_subcategory = coalesce(artwork_task.task_subcategory, asset.key)
  from (values ('Create Spotify Canvas ' || new.title, 'canvas', 7), ('Create Sky ' || new.title, 'sky', 8)) as asset(title, key, position)
  where artwork_task.song_id = new.id and artwork_task.title = asset.title
    and (artwork_task.parent_task_id, artwork_task.song_workflow_key, artwork_task.workflow_order, artwork_task.task_category, artwork_task.task_subcategory)
      is distinct from (parent_id, asset.key, asset.position, 'admin', coalesce(artwork_task.task_subcategory, asset.key));
  return new;
end;
$$;

create or replace function public.set_song_sky_video_task_category()
returns trigger
language plpgsql
as $$
begin
  if new.song_id is not null and new.title ilike 'Create Sky %' then
    new.task_category := 'admin';
  end if;
  return new;
end;
$$;

-- Preserve the existing deliverable row when present. Carry over completion
-- from the old animation row and reattach any of its subtasks before deletion.
do $$
declare
  asset record;
  retained_id uuid;
begin
  for asset in
    select song.id as song_id, parent.id as parent_id, kind.key, kind.position,
           kind.canonical_title, kind.legacy_titles
    from public.songs song
    cross join lateral (values
      ('canvas', 7, 'Create Spotify Canvas ' || song.title, array['Animate vertical cover art']),
      ('sky', 8, 'Create Sky ' || song.title,
        array['Create Sky video ' || song.title, 'Animate horizontal cover art for Sky', 'Animate Sky for ' || song.title])
    ) as kind(key, position, canonical_title, legacy_titles)
    left join public.admin_tasks parent on parent.song_id = song.id and parent.title = 'Make cover art ' || song.title
  loop
    select id into retained_id
    from public.admin_tasks task
    where task.song_id = asset.song_id and task.content_item_id is null and (task.title = asset.canonical_title or task.title = any(asset.legacy_titles))
    order by (task.title = asset.canonical_title) desc, array_position(asset.legacy_titles, task.title), task.created_at, task.id
    limit 1;
    if retained_id is null then continue; end if;

    -- The old animation can still own this unique workflow key.
    update public.admin_tasks task
    set song_workflow_key = null
    where task.song_id = asset.song_id and task.id <> retained_id
      and task.content_item_id is null and task.title = any(asset.legacy_titles)
      and task.song_workflow_key = asset.key;

    update public.admin_tasks task
    set title = asset.canonical_title,
        parent_task_id = case
          when asset.parent_id is not null then asset.parent_id
          when not exists (
            select 1 from public.admin_tasks duplicate
            where duplicate.id = task.parent_task_id and duplicate.song_id = asset.song_id
              and duplicate.content_item_id is null and duplicate.title = any(asset.legacy_titles)
          ) then task.parent_task_id
        end,
        song_workflow_key = asset.key, workflow_order = asset.position, task_category = 'admin',
        task_subcategory = coalesce(task.task_subcategory, asset.key),
        status = case when exists (
          select 1 from public.admin_tasks old_task
          where old_task.song_id = asset.song_id and old_task.content_item_id is null and old_task.title = any(asset.legacy_titles) and old_task.status = 'done'
        ) then 'done' else task.status end,
        due_at_is_manual = false, updated_at = now()
    where task.id = retained_id;

    update public.admin_tasks child
    set parent_task_id = retained_id
    from public.admin_tasks duplicate
    where child.parent_task_id = duplicate.id and child.id <> retained_id
      and duplicate.song_id = asset.song_id and duplicate.content_item_id is null and duplicate.id <> retained_id
      and duplicate.title = any(asset.legacy_titles);

    delete from public.admin_tasks task
    where task.song_id = asset.song_id and task.content_item_id is null and task.id <> retained_id and task.title = any(asset.legacy_titles);
  end loop;
end;
$$;

create or replace function public.song_task_release_offset(task_row public.admin_tasks)
returns integer
language sql
immutable
as $$
  select case
    when task_row.content_item_id is null and (
      task_row.song_workflow_key in ('mix', 'mixed') or task_row.title ilike 'Mix %'
    ) then 10
    when task_row.content_item_id is null
      and task_row.title ~* '^(Create (vertical|horizontal)|Make square) cover art( |$)' then 28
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
    when task_row.title ilike 'Make song layback %' then 9
    when task_row.title ilike '%layback%' then 14
    when task_row.title ilike '%video after recording%' then 7
    when task_row.title ilike '%shorts%' then 2
    when task_row.parent_task_id is not null then 14
    else 7
  end;
$$;

-- Use the saved anchor date, including a manually set or cleared date.
create or replace function public.sync_linked_song_task_dates(target_song_id uuid)
returns void
language sql
as $$
  with dates as (
    select
      (
        select task.due_at + 1
        from public.admin_tasks task
        where task.song_id = song.id and task.content_item_id is null and (task.title ilike 'Mix %' or task.song_workflow_key in ('mix', 'mixed'))
        order by (task.title = 'Mix ' || song.title) desc,
                 (task.title ilike 'Mix and master %'), task.created_at, task.id
        limit 1
      ) as layback,
      (select due_at from public.admin_tasks where song_id = song.id and content_item_id is null and title = 'Create vertical cover art image') as canvas,
      (select due_at from public.admin_tasks where song_id = song.id and content_item_id is null and title = 'Create horizontal cover art image') as sky
    from public.songs song
    where song.id = target_song_id
  )
  update public.admin_tasks task
  set due_at = linked.due_at, updated_at = now()
  from dates
  cross join lateral (values
    ('Make song layback %', dates.layback),
    ('Create Spotify Canvas %', dates.canvas),
    ('Create Sky %', dates.sky)
  ) as linked(title, due_at)
  where task.song_id = target_song_id and task.content_item_id is null and task.title ilike linked.title
    and task.due_at is distinct from linked.due_at;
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

create or replace function public.sync_linked_song_task_dates_after_change()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if old.title ~* '^(Mix |Create (vertical|horizontal) cover art)' or old.song_workflow_key in ('mix', 'mixed') then
      perform public.sync_linked_song_task_dates(old.song_id);
    end if;
  elsif tg_op = 'INSERT' or old.song_id is distinct from new.song_id or old.title is distinct from new.title then
    perform public.sync_linked_song_task_dates(new.song_id);
    if tg_op = 'UPDATE' and old.song_id is distinct from new.song_id then
      perform public.sync_linked_song_task_dates(old.song_id);
    end if;
  elsif new.due_at is distinct from old.due_at
        and (new.title ~* '^(Mix |Create (vertical|horizontal) cover art)' or new.song_workflow_key in ('mix', 'mixed')) then
    perform public.sync_linked_song_task_dates(new.song_id);
  end if;
  return null;
end;
$$;

drop trigger if exists sync_linked_song_task_dates_after_change on public.admin_tasks;
create trigger sync_linked_song_task_dates_after_change
after insert or update of song_id, title, song_workflow_key, due_at or delete on public.admin_tasks
for each row execute function public.sync_linked_song_task_dates_after_change();

update public.admin_tasks task
set due_at = song.release_date - public.song_task_release_offset(task), updated_at = now()
from public.songs song
where task.song_id = song.id and task.content_item_id is null and not task.due_at_is_manual and song.release_date is not null
  and (task.title ~* '^(Mix |Create (vertical|horizontal) cover art)' or task.song_workflow_key in ('mix', 'mixed'))
  and task.due_at is distinct from song.release_date - public.song_task_release_offset(task);

update public.admin_tasks
set due_at_is_manual = false
where song_id is not null and content_item_id is null and title ilike 'Make song layback %' and due_at_is_manual;

select public.sync_linked_song_task_dates(id) from public.songs where slug is not null;

revoke all on function public.sync_linked_song_task_dates(uuid) from public, anon, authenticated;
revoke all on function public.sync_linked_song_task_dates_after_change() from public, anon, authenticated;
grant execute on function public.sync_linked_song_task_dates(uuid) to service_role;

-- Square artwork is the first cover art step for every existing song.
insert into public.admin_tasks (business_area, song_id, title, description, task_category, parent_task_id, workflow_order, status)
select parent.business_area, parent.song_id, 'Make square cover art', 'Prepare the square release artwork.', 'admin', parent.id, 6,
       case when parent.status = 'done' then 'done' else 'todo' end
from public.admin_tasks parent
join public.songs song on song.id = parent.song_id
where parent.content_item_id is null and parent.title = 'Make cover art ' || song.title
on conflict (song_id, title) where song_id is not null do nothing;

commit;
