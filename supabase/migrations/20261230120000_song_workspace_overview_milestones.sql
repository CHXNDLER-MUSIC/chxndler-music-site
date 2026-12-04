-- Make Song Workspace progress use its existing admin_tasks rows as the
-- persisted source of truth. Existing task rows are retained and tagged so
-- legacy task names can be reused without duplicate milestone records.
alter table public.admin_tasks
  add column if not exists song_workflow_key text,
  add column if not exists workflow_order integer,
  add column if not exists due_at_is_manual boolean not null default false;

-- Dates already present before automatic scheduling are user-owned overrides.
update public.admin_tasks
set due_at_is_manual = true
where due_at is not null and due_at_is_manual = false;

-- Tag existing tasks rather than inserting duplicates. Legacy "Record lyrics"
-- rows and current "Record vocals" rows share the same recorded-stage flag.
update public.admin_tasks set song_workflow_key = 'instrumental', workflow_order = 1
where song_id is not null and (title ilike '%instrumental%' or title = 'Finish instrumental');
update public.admin_tasks set song_workflow_key = 'lyrics', workflow_order = 2
where song_id is not null and (title ilike 'Finish lyrics%' or title ilike 'Write lyrics%');
update public.admin_tasks set song_workflow_key = 'recorded', workflow_order = 3
where song_id is not null and (title ilike 'Record vocals%' or title ilike 'Record lyrics%');
update public.admin_tasks set song_workflow_key = 'mixed', workflow_order = 4
where song_id is not null and (title ilike 'Mix song%' or title ilike 'Mix and master%' or title ilike 'Mix %');
update public.admin_tasks set song_workflow_key = 'mastered', workflow_order = 5
where song_id is not null and (title ilike 'Master song%' or title ilike 'Master %') and title not ilike 'Mix and master%';

update public.admin_tasks set song_workflow_key = 'cover_art', workflow_order = 6
where song_id is not null and (title ilike 'Create cover art%' or title ilike 'Make cover art%');
update public.admin_tasks set song_workflow_key = 'canvas', workflow_order = 7
where song_id is not null and (title ilike 'Animate vertical cover art%' or title ilike 'Create Spotify Canvas%');
update public.admin_tasks set song_workflow_key = 'sky', workflow_order = 8
where song_id is not null and (title ilike 'Animate horizontal cover art for Sky%' or title ilike 'Create Sky video%');
update public.admin_tasks set song_workflow_key = 'card', workflow_order = 9
where song_id is not null and title ilike 'Create CHXNDLER Card%';
update public.admin_tasks set song_workflow_key = 'music_video', workflow_order = 10
where song_id is not null and (title ilike 'Edit full music video%' or title ilike 'Create Music Video%');
update public.admin_tasks set song_workflow_key = 'distribution', workflow_order = 11
where song_id is not null and title ilike 'Submit to DistroKid%';

create index if not exists admin_tasks_song_workflow_idx
  on public.admin_tasks(song_id, song_workflow_key) where song_id is not null and song_workflow_key is not null;

-- Existing song triggers used to reconcile every workflow task whenever any
-- production flag changed. Limit status reconciliation to the flag that
-- actually changed so unrelated asset task history is not overwritten.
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
    ('Create Sky video ' || new.title, coalesce((stage->>'sky')::boolean, false) or nullif(new.sky_video_url, '') is not null, tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'sky' is distinct from stage->>'sky' or old.sky_video_url is distinct from new.sky_video_url),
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
    ('Mix and master ' || new.title, 'music', coalesce((stage->>'mixed')::boolean, false) or coalesce((stage->>'mix')::boolean, false), tg_op = 'INSERT' or old.title is distinct from new.title or old.slug is distinct from new.slug or old.production_stages->>'mixed' is distinct from stage->>'mixed' or old.production_stages->>'mix' is distinct from stage->>'mix'),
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

-- The existing task catalog has no separate instrumental or master task. Add
-- only those missing production tasks; retain the older combined Mix and master
-- task as the Mix source. Seed completion from the existing production flags.
create or replace function public.ensure_song_workspace_production_tasks(target_song_id uuid)
returns void
language plpgsql
as $$
declare
  song_row public.songs%rowtype;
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

  select id into existing_task_id
  from public.admin_tasks
  where song_id = song_row.id and (song_workflow_key = 'mastered' or title ilike 'Master song%' or title ilike 'Master %')
    and title not ilike 'Mix and master%'
  order by case when song_workflow_key = 'mastered' then 0 else 1 end, created_at
  limit 1;
  if existing_task_id is null then
    insert into public.admin_tasks (business_area, song_id, title, description, task_category, status, song_workflow_key, workflow_order)
    values ('unreleased_song', song_row.id, 'Master song', 'Finalize the mastered release audio.', 'music',
      case when coalesce((song_row.production_stages->>'mastered')::boolean, false)
          or exists (select 1 from public.admin_tasks where song_id = song_row.id and title ilike 'Mix and master%' and status = 'done')
        then 'done' else 'todo' end,
      'mastered', 5)
    on conflict (song_id, title) where song_id is not null do nothing;
  else
    update public.admin_tasks set song_workflow_key = 'mastered', workflow_order = 5 where id = existing_task_id;
  end if;

  update public.admin_tasks task
  set song_workflow_key = case
        when task.title ilike '%instrumental%' then 'instrumental'
        when task.title ilike 'Finish lyrics%' or task.title ilike 'Write lyrics%' then 'lyrics'
        when task.title ilike 'Record vocals%' or task.title ilike 'Record lyrics%' then 'recorded'
        when task.title ilike 'Master song%' or (task.title ilike 'Master %' and task.title not ilike 'Mix and master%') then 'mastered'
        when task.title ilike 'Mix song%' or task.title ilike 'Mix and master%' or task.title ilike 'Mix %' then 'mixed'
        when task.title ilike 'Create cover art%' or task.title ilike 'Make cover art%' then 'cover_art'
        when task.title ilike 'Animate vertical cover art%' or task.title ilike 'Create Spotify Canvas%' then 'canvas'
        when task.title ilike 'Animate horizontal cover art for Sky%' or task.title ilike 'Create Sky video%' then 'sky'
        when task.title ilike 'Create CHXNDLER Card%' then 'card'
        when task.title ilike 'Edit full music video%' or task.title ilike 'Create Music Video%' then 'music_video'
        when task.title ilike 'Submit to DistroKid%' then 'distribution'
        else task.song_workflow_key end,
      workflow_order = case
        when task.title ilike '%instrumental%' then 1
        when task.title ilike 'Finish lyrics%' or task.title ilike 'Write lyrics%' then 2
        when task.title ilike 'Record vocals%' or task.title ilike 'Record lyrics%' then 3
        when task.title ilike 'Mix song%' or task.title ilike 'Mix and master%' or task.title ilike 'Mix %' then 4
        when task.title ilike 'Master song%' or (task.title ilike 'Master %' and task.title not ilike 'Mix and master%') then 5
        when task.title ilike 'Create cover art%' or task.title ilike 'Make cover art%' then 6
        when task.title ilike 'Animate vertical cover art%' or task.title ilike 'Create Spotify Canvas%' then 7
        when task.title ilike 'Animate horizontal cover art for Sky%' or task.title ilike 'Create Sky video%' then 8
        when task.title ilike 'Create CHXNDLER Card%' then 9
        when task.title ilike 'Edit full music video%' or task.title ilike 'Create Music Video%' then 10
        when task.title ilike 'Submit to DistroKid%' then 11
        else task.workflow_order end
  where task.song_id = song_row.id;
end;
$$;

do $$
declare song_row record;
begin
  for song_row in select id from public.songs where slug is not null loop
    perform public.ensure_song_workspace_production_tasks(song_row.id);
  end loop;
end;
$$;

create or replace function public.sync_song_workspace_milestone_task_status()
returns trigger
language plpgsql
as $$
declare
  stage_key text := new.song_workflow_key;
  stage_name text;
  stage_value boolean;
  stages jsonb;
begin
  if new.song_id is null or stage_key is null or old.status is not distinct from new.status then return new; end if;
  stage_name := case stage_key
    when 'instrumental' then 'instrumental'
    when 'lyrics' then 'lyrics'
    when 'recorded' then 'recorded'
    when 'mixed' then 'mix'
    when 'mastered' then 'mastered'
    else null end;
  if stage_name is null then return new; end if;
  stage_value := new.status = 'done';
  select coalesce(production_stages, '{}'::jsonb) into stages from public.songs where id = new.song_id;
  if stages is null then return new; end if;
  stages := jsonb_set(stages, array[stage_name], to_jsonb(stage_value), true);
  if stage_key = 'lyrics' then stages := jsonb_set(stages, '{write}', to_jsonb(stage_value), true); end if;
  if stage_key = 'recorded' then stages := jsonb_set(stages, '{record}', to_jsonb(stage_value), true); end if;
  if stage_key = 'mixed' then stages := jsonb_set(stages, '{mixed}', to_jsonb(stage_value), true); end if;
  update public.songs set production_stages = stages where id = new.song_id and production_stages is distinct from stages;
  return new;
end;
$$;

drop trigger if exists sync_song_workspace_milestone_task_status on public.admin_tasks;
create trigger sync_song_workspace_milestone_task_status
after update of status on public.admin_tasks
for each row when (old.status is distinct from new.status)
execute function public.sync_song_workspace_milestone_task_status();

create or replace function public.sync_song_workspace_milestone_song_status()
returns trigger
language plpgsql
as $$
declare
  milestone record;
  stage jsonb := coalesce(new.production_stages, '{}'::jsonb);
begin
  if old.production_stages is null then return new; end if;
  for milestone in
    select key, old_value, new_value from (values
      ('instrumental', coalesce((old.production_stages->>'instrumental')::boolean, false), coalesce((stage->>'instrumental')::boolean, false)),
      ('lyrics', coalesce((old.production_stages->>'lyrics')::boolean, false) or coalesce((old.production_stages->>'write')::boolean, false), coalesce((stage->>'lyrics')::boolean, false) or coalesce((stage->>'write')::boolean, false)),
      ('recorded', coalesce((old.production_stages->>'recorded')::boolean, false) or coalesce((old.production_stages->>'record')::boolean, false), coalesce((stage->>'recorded')::boolean, false) or coalesce((stage->>'record')::boolean, false)),
      ('mixed', coalesce((old.production_stages->>'mixed')::boolean, false) or coalesce((old.production_stages->>'mix')::boolean, false), coalesce((stage->>'mixed')::boolean, false) or coalesce((stage->>'mix')::boolean, false)),
      ('mastered', coalesce((old.production_stages->>'mastered')::boolean, false), coalesce((stage->>'mastered')::boolean, false))
    ) as changes(key, old_value, new_value)
    where old_value is distinct from new_value
  loop
    update public.admin_tasks set status = case when milestone.new_value then 'done' else 'todo' end, updated_at = now()
    where song_id = new.id and song_workflow_key = milestone.key and status is distinct from case when milestone.new_value then 'done' else 'todo' end;
  end loop;
  return new;
end;
$$;

drop trigger if exists sync_song_workspace_milestone_song_status on public.songs;
create trigger sync_song_workspace_milestone_song_status
after update of production_stages on public.songs
for each row execute function public.sync_song_workspace_milestone_song_status();

create or replace function public.sync_song_workspace_instrumental_schedule()
returns trigger
language plpgsql
as $$
begin
  perform public.ensure_song_workspace_production_tasks(new.id);
  if tg_op = 'UPDATE' and old.release_date is distinct from new.release_date then
    update public.admin_tasks
    set due_at = case when new.release_date is null then null else new.release_date - 28 end, updated_at = now()
    where song_id = new.id and song_workflow_key = 'instrumental' and due_at_is_manual = false;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_song_workspace_instrumental_schedule on public.songs;
create trigger sync_song_workspace_instrumental_schedule
after insert or update of release_date, production_stages on public.songs
for each row execute function public.sync_song_workspace_instrumental_schedule();

-- Align legacy production fields with completed task history. For the old
-- combined "Mix and master" task, its completed state seeds both new stages.
update public.songs song
set production_stages = coalesce(song.production_stages, '{}'::jsonb) || jsonb_build_object(
  'instrumental', coalesce((song.production_stages->>'instrumental')::boolean, false) or exists (select 1 from public.admin_tasks task where task.song_id = song.id and task.song_workflow_key = 'instrumental' and task.status = 'done'),
  'lyrics', coalesce((song.production_stages->>'lyrics')::boolean, false) or coalesce((song.production_stages->>'write')::boolean, false) or exists (select 1 from public.admin_tasks task where task.song_id = song.id and task.song_workflow_key = 'lyrics' and task.status = 'done'),
  'write', coalesce((song.production_stages->>'lyrics')::boolean, false) or coalesce((song.production_stages->>'write')::boolean, false) or exists (select 1 from public.admin_tasks task where task.song_id = song.id and task.song_workflow_key = 'lyrics' and task.status = 'done'),
  'recorded', coalesce((song.production_stages->>'recorded')::boolean, false) or coalesce((song.production_stages->>'record')::boolean, false) or exists (select 1 from public.admin_tasks task where task.song_id = song.id and task.song_workflow_key = 'recorded' and task.status = 'done'),
  'record', coalesce((song.production_stages->>'recorded')::boolean, false) or coalesce((song.production_stages->>'record')::boolean, false) or exists (select 1 from public.admin_tasks task where task.song_id = song.id and task.song_workflow_key = 'recorded' and task.status = 'done'),
  'mixed', coalesce((song.production_stages->>'mixed')::boolean, false) or coalesce((song.production_stages->>'mix')::boolean, false) or exists (select 1 from public.admin_tasks task where task.song_id = song.id and task.song_workflow_key = 'mixed' and task.status = 'done'),
  'mix', coalesce((song.production_stages->>'mixed')::boolean, false) or coalesce((song.production_stages->>'mix')::boolean, false) or exists (select 1 from public.admin_tasks task where task.song_id = song.id and task.song_workflow_key = 'mixed' and task.status = 'done'),
  'mastered', coalesce((song.production_stages->>'mastered')::boolean, false) or exists (select 1 from public.admin_tasks task where task.song_id = song.id and (task.song_workflow_key = 'mastered' or task.title ilike 'Mix and master%') and task.status = 'done')
);

revoke all on function public.ensure_song_workspace_production_tasks(uuid) from public, anon, authenticated;
revoke all on function public.sync_song_workspace_milestone_task_status() from public, anon, authenticated;
revoke all on function public.sync_song_workspace_milestone_song_status() from public, anon, authenticated;
revoke all on function public.sync_song_workspace_instrumental_schedule() from public, anon, authenticated;
