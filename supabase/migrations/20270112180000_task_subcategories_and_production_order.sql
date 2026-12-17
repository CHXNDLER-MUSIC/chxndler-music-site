alter table public.admin_tasks
  add column task_subcategory text
  check (task_subcategory in (
    'production', 'cover_art', 'card', 'sky', 'canvas', 'music_video',
    'distribution', 'other'
  ));

create function public.infer_song_task_subcategory(task_title text, workflow_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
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

create function public.set_song_task_subcategory()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.song_id is not null and new.task_subcategory is null then
    new.task_subcategory := public.infer_song_task_subcategory(new.title, new.song_workflow_key);
  end if;
  return new;
end;
$$;

create trigger set_song_task_subcategory
before insert on public.admin_tasks
for each row execute function public.set_song_task_subcategory();

revoke all on function public.set_song_task_subcategory() from public, anon, authenticated;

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
    ('Create Sky video ' || new.title, 'editing', coalesce((stage->>'sky')::boolean, false) or nullif(new.sky_video_url, '') is not null, tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'sky' is distinct from stage->>'sky' or old.sky_video_url is distinct from new.sky_video_url),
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
    ('unreleased_song', new.id, 'Animate vertical cover art', 'Animate the vertical cover image.', 'editing', parent_id),
    ('unreleased_song', new.id, 'Create horizontal cover art image', 'Prepare the horizontal artwork for the song visual.', 'editing', parent_id),
    ('unreleased_song', new.id, 'Animate horizontal cover art for Sky', 'Animate the horizontal artwork to create the Sky video.', 'editing', parent_id)
  on conflict (song_id, title) where song_id is not null do update set parent_task_id = excluded.parent_task_id, task_category = excluded.task_category;
  return new;
end;
$$;

create or replace function public.ensure_song_workspace_production_tasks(target_song_id uuid)
returns void
language plpgsql
as $$
declare
  song_row public.songs%rowtype;
  milestone record;
  existing_task_id uuid;
begin
  select * into song_row from public.songs where id = target_song_id;
  if not found or song_row.slug is null then return; end if;

  select id into existing_task_id
  from public.admin_tasks
  where song_id = song_row.id and (song_workflow_key = 'instrumental' or title ilike '%instrumental%')
  order by case when song_workflow_key = 'instrumental' then 0 else 1 end, created_at
  limit 1;
  if existing_task_id is null then
    insert into public.admin_tasks (business_area, song_id, title, description, task_category, status, due_at, due_at_is_manual, song_workflow_key, workflow_order)
    values ('unreleased_song', song_row.id, 'Finish instrumental', 'Complete the instrumental arrangement before vocals.', 'music',
      case when coalesce((song_row.production_stages->>'instrumental')::boolean, false) then 'done' else 'todo' end,
      case when song_row.release_date is null then null else song_row.release_date - 28 end, false, 'instrumental', 1)
    on conflict (song_id, title) where song_id is not null do nothing;
  else
    update public.admin_tasks
    set song_workflow_key = 'instrumental', workflow_order = 1,
        due_at = case when due_at_is_manual then due_at when song_row.release_date is null then null else song_row.release_date - 28 end,
        status = case when coalesce((song_row.production_stages->>'instrumental')::boolean, false) then 'done' else status end,
        updated_at = now()
    where id = existing_task_id;
  end if;

  for milestone in select * from (values
    ('lyrics', 2, '^(finish|complete|write) lyrics( |$)', '^(finish|complete) lyrics( |$)'),
    ('recorded', 3, '^(record (vocals|lyrics)|(finish|complete) vocals)( |$)', '^record vocals( |$)'),
    ('mixed', 4, '^((finish|complete) )?mix( |$)', '^mix song( |$)'),
    ('cover_art', 6, '^(create|make) cover art( |$)', '^make cover art( |$)'),
    ('canvas', 7, '^(animate vertical cover art|create spotify canvas)( |$)', '^animate vertical cover art( |$)'),
    ('sky', 8, '^(animate horizontal cover art for sky|create sky video)( |$)', '^animate horizontal cover art for sky( |$)'),
    ('card', 9, '^create chxndler card( |$)', '^create chxndler card( |$)'),
    ('music_video', 10, '^(edit full music video|create music video)( |$)', '^edit full music video( |$)'),
    ('distribution', 11, '^submit to distrokid( |$)', '^submit to distrokid( |$)')
  ) as milestones(key, sort_order, title_pattern, preferred_title_pattern)
  loop
    select id into existing_task_id
    from public.admin_tasks
    where song_id = song_row.id
      and (song_workflow_key = milestone.key or (song_workflow_key is null and title ~* milestone.title_pattern))
    order by (song_workflow_key is not null) desc, (title ~* milestone.preferred_title_pattern) desc, created_at, id
    limit 1;

    update public.admin_tasks
    set song_workflow_key = milestone.key, workflow_order = milestone.sort_order
    where id = existing_task_id
      and (song_workflow_key is distinct from milestone.key or workflow_order is distinct from milestone.sort_order);
  end loop;
end;
$$;

-- Carry the combined mix task forward as "Mix <song>". Where that
-- title already exists, keep its row and move any subtasks and completion to it.
do $$
declare
  legacy record;
  replacement_id uuid;
  replacement_title text;
begin
  for legacy in
    select * from public.admin_tasks
    where song_id is not null and content_item_id is null
      and title ~* '^mix and master( |$)'
  loop
    replacement_title := regexp_replace(legacy.title, '^mix and master', 'Mix', 'i');
    select id into replacement_id from public.admin_tasks
    where song_id = legacy.song_id and title = replacement_title;

    if replacement_id is null then
      update public.admin_tasks set title = replacement_title where id = legacy.id;
    else
      update public.admin_tasks
      set parent_task_id = case when id = replacement_id then null else replacement_id end
      where parent_task_id = legacy.id;
      delete from public.admin_tasks where id = legacy.id;
      update public.admin_tasks
      set song_workflow_key = coalesce(legacy.song_workflow_key, song_workflow_key),
          workflow_order = coalesce(legacy.workflow_order, workflow_order),
          status = case when legacy.status = 'done' or status = 'todo' then legacy.status else status end,
          due_at = case when legacy.due_at_is_manual and not due_at_is_manual then legacy.due_at else due_at end,
          due_at_is_manual = due_at_is_manual or legacy.due_at_is_manual
      where id = replacement_id;
    end if;
  end loop;
end;
$$;

-- Keep any subtasks attached above the retired mastering row.
update public.admin_tasks child
set parent_task_id = null
from public.admin_tasks parent
where child.parent_task_id = parent.id
  and parent.song_id is not null and parent.content_item_id is null
  and parent.title ~* '^master song( |$)';

delete from public.admin_tasks
where song_id is not null and content_item_id is null
  and title ~* '^master song( |$)';

update public.admin_tasks
set task_subcategory = public.infer_song_task_subcategory(title, song_workflow_key)
where song_id is not null and task_subcategory is null;
