-- Studio feedback, supporting files and atomic revision publishing.
alter table public.collab_feedback
  add column if not exists categories text[] not null default '{}',
  add column if not exists resolved_by text,
  add column if not exists resolved_at timestamptz,
  add column if not exists resolution_demo_version_id uuid references public.collab_demo_versions(id) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists revision_history jsonb not null default '[]'::jsonb;
alter table public.collab_demo_versions
  add column if not exists draft_resolution_selections jsonb not null default '[]'::jsonb;
update public.collab_feedback set categories = array[case when category = 'Other' then 'General' else category end]
  where cardinality(categories) = 0;
alter table public.collab_feedback drop constraint if exists collab_feedback_category_check;
alter table public.collab_feedback add constraint collab_feedback_category_check
  check (category in ('Vocals','Music','Lyrics','Production','General','Other'));

create table if not exists public.collab_demo_revision_items (
  id uuid primary key default gen_random_uuid(),
  demo_version_id uuid not null references public.collab_demo_versions(id) on delete cascade,
  feedback_id uuid not null references public.collab_feedback(id) on delete cascade,
  change_description text not null default '',
  revision_start_seconds numeric(10,3),
  revision_end_seconds numeric(10,3),
  created_at timestamptz not null default now(),
  check (revision_start_seconds is null or (revision_start_seconds >= 0 and (revision_end_seconds is null or revision_end_seconds > revision_start_seconds))),
  unique(demo_version_id, feedback_id)
);

create table if not exists public.collab_shared_files (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.collaboration_requests(id) on delete cascade,
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null,
  file_size bigint not null check(file_size > 0),
  description text not null default '',
  uploaded_by_role text not null check(uploaded_by_role in ('admin','collaborator')),
  uploaded_by text not null,
  created_at timestamptz not null default now()
);
create index if not exists collab_shared_files_request_idx on public.collab_shared_files(request_id, created_at desc);
alter table public.collab_shared_files enable row level security;
alter table public.collab_demo_revision_items enable row level security;
revoke all on public.collab_shared_files, public.collab_demo_revision_items from anon, authenticated;
grant all on public.collab_shared_files, public.collab_demo_revision_items to service_role;
update storage.buckets set allowed_mime_types = null, file_size_limit = 157286400
  where id = 'collaboration-workspace';

-- Publish is idempotent and applies all selected resolutions/replies in one DB transaction.
create or replace function public.publish_collab_demo_version(
  p_demo_id uuid, p_request_ids uuid[], p_resolutions jsonb, p_actor text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.collab_demo_versions%rowtype; target uuid; item jsonb; f uuid; description text; changed integer := 0; already_shared boolean := false; revision_start numeric; revision_end numeric;
begin
  select * into d from public.collab_demo_versions where id = p_demo_id for update;
  if not found then raise exception 'demo not found'; end if;
  already_shared := d.status = 'shared';
  if coalesce(array_length(p_request_ids,1),0) = 0 then raise exception 'select at least one collaborator'; end if;
  foreach target in array p_request_ids loop
    if not exists(select 1 from public.collaboration_requests r where r.id=target and r.song_id=d.song_id
      and r.status in ('approved','agreement_pending','signed','in_progress','completed')
      and coalesce(r.workspace_status,'') <> 'terminated') then raise exception 'invalid collaborator'; end if;
    insert into public.collab_demo_shares(demo_version_id,request_id,invite_id)
      select d.id,r.id,r.invite_id from public.collaboration_requests r where r.id=target
      on conflict(demo_version_id,request_id) do nothing;
  end loop;
  if not already_shared then
    for item in select value from jsonb_array_elements(coalesce(p_resolutions,'[]'::jsonb)) loop
      f := nullif(item->>'feedback_id','')::uuid;
      description := left(trim(coalesce(item->>'description','')),1000);
      revision_start := nullif(item->>'start_seconds','')::numeric;
      revision_end := nullif(item->>'end_seconds','')::numeric;
      if revision_start is not null and (revision_start < 0 or (revision_end is not null and revision_end <= revision_start)) then raise exception 'invalid revision timestamps'; end if;
      if f is not null and exists(select 1 from public.collab_feedback x where x.id=f
        and x.status='open' and x.demo_version_id <> d.id and x.request_id=any(p_request_ids)) then
        update public.collab_feedback set status='resolved',resolved_by=p_actor,resolved_at=now(),resolution_demo_version_id=d.id
          where id=f and status='open';
        if found then
          insert into public.collab_demo_revision_items(demo_version_id,feedback_id,change_description,revision_start_seconds,revision_end_seconds)
            values(d.id,f,description,revision_start,revision_end) on conflict(demo_version_id,feedback_id) do nothing;
          insert into public.collab_feedback_replies(feedback_id,author_role,author_name,comment)
            values(f,'admin',p_actor,case when description<>'' then description else 'Resolved in Version '||d.version||' by '||p_actor||'.' end);
          changed := changed + 1;
        end if;
      end if;
    end loop;
  else
    select count(*) into changed from public.collab_demo_revision_items i
      join public.collab_feedback f on f.id=i.feedback_id where i.demo_version_id=d.id and f.request_id=any(p_request_ids);
  end if;
  update public.collab_demo_versions set status='shared',shared_at=coalesce(shared_at,now()) where id=d.id;
  return jsonb_build_object('already_shared',already_shared,'version',d.version,'resolved',changed);
end $$;
revoke all on function public.publish_collab_demo_version(uuid,uuid[],jsonb,text) from public,anon,authenticated;
grant execute on function public.publish_collab_demo_version(uuid,uuid[],jsonb,text) to service_role;
