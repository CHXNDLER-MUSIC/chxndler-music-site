-- Private collaboration workspace: song-level demo files, request-scoped access.
alter table public.collaboration_requests
  add column if not exists workspace_status text,
  add column if not exists delivery_deadline_override date;
alter table public.collaboration_requests drop constraint if exists collaboration_requests_workspace_status_check;
alter table public.collaboration_requests add constraint collaboration_requests_workspace_status_check
  check (workspace_status is null or workspace_status in ('awaiting_signature','in_progress','awaiting_review','revisions_requested','approved','completed','terminated'));
create table if not exists public.collab_demo_versions (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  version integer not null check (version > 0),
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null check (mime_type in ('audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/m4a','audio/x-m4a','audio/aac')),
  file_size bigint not null check (file_size > 0),
  notes text not null default '',
  status text not null default 'draft' check (status in ('draft','shared')),
  allow_download boolean not null default false,
  uploaded_by text not null,
  uploaded_at timestamptz not null default now(),
  shared_at timestamptz,
  unique(song_id, version)
);
create index if not exists collab_demo_versions_song_latest_idx on public.collab_demo_versions(song_id, version desc);

create or replace function public.reserve_collab_demo_version(
  p_song_id uuid, p_original_filename text, p_mime_type text, p_file_size bigint,
  p_notes text, p_uploaded_by text, p_allow_download boolean
) returns table(id uuid, version integer, storage_path text)
language plpgsql security definer set search_path = public as $$
declare next_version integer; new_id uuid := gen_random_uuid(); new_path text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_song_id::text, 0));
  select coalesce(max(d.version), 0) + 1 into next_version
    from public.collab_demo_versions d where d.song_id = p_song_id;
  new_path := 'songs/' || p_song_id::text || '/' || next_version::text || '-' || new_id::text;
  insert into public.collab_demo_versions(id,song_id,version,storage_path,original_filename,mime_type,file_size,notes,uploaded_by,allow_download)
    values(new_id,p_song_id,next_version,new_path,p_original_filename,p_mime_type,p_file_size,coalesce(p_notes,''),p_uploaded_by,p_allow_download);
  return query select new_id,next_version,new_path;
end $$;
revoke all on function public.reserve_collab_demo_version(uuid,text,text,bigint,text,text,boolean) from public,anon,authenticated;
grant execute on function public.reserve_collab_demo_version(uuid,text,text,bigint,text,text,boolean) to service_role;

create table if not exists public.collab_demo_shares (
  demo_version_id uuid not null references public.collab_demo_versions(id) on delete cascade,
  request_id uuid not null references public.collaboration_requests(id) on delete cascade,
  invite_id uuid references public.collaboration_invites(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key(demo_version_id, request_id)
);
create index if not exists collab_demo_shares_request_idx on public.collab_demo_shares(request_id, demo_version_id);

create table if not exists public.collab_feedback (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.collaboration_requests(id) on delete cascade,
  demo_version_id uuid not null references public.collab_demo_versions(id) on delete cascade,
  author_role text not null check (author_role in ('admin','collaborator')),
  author_name text not null,
  category text not null check (category in ('Vocals','Music','Lyrics','Other')),
  comment text not null check (length(trim(comment)) between 1 and 5000),
  scope text not null check (scope in ('moment','section','song')),
  start_seconds numeric(10,3),
  end_seconds numeric(10,3),
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(),
  check ((scope = 'song' and start_seconds is null and end_seconds is null) or
         (scope = 'moment' and start_seconds >= 0 and end_seconds is null) or
         (scope = 'section' and start_seconds >= 0 and end_seconds > start_seconds))
);
create index if not exists collab_feedback_version_idx on public.collab_feedback(request_id, demo_version_id, created_at desc);
create index if not exists collab_feedback_status_idx on public.collab_feedback(request_id, demo_version_id, status, category);

create table if not exists public.collab_feedback_replies (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references public.collab_feedback(id) on delete cascade,
  author_role text not null check (author_role in ('admin','collaborator')),
  author_name text not null,
  comment text not null check (length(trim(comment)) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index if not exists collab_feedback_replies_feedback_idx on public.collab_feedback_replies(feedback_id, created_at);

create table if not exists public.collab_contribution_versions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.collaboration_requests(id) on delete cascade,
  version integer not null check (version > 0),
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0),
  notes text not null default '',
  uploaded_by_role text not null check (uploaded_by_role in ('admin','collaborator')),
  uploaded_by text not null,
  review_status text not null default 'awaiting_review' check (review_status in ('awaiting_review','revision_requested','approved')),
  review_instructions text not null default '',
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(request_id, version)
);
create index if not exists collab_contribution_versions_request_idx on public.collab_contribution_versions(request_id, version desc);
create or replace function public.reserve_collab_contribution_version(
  p_request_id uuid, p_original_filename text, p_mime_type text, p_file_size bigint,
  p_notes text, p_uploaded_by text
) returns table(id uuid, version integer, storage_path text)
language plpgsql security definer set search_path = public as $$
declare next_version integer; new_id uuid := gen_random_uuid(); new_path text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 1));
  select coalesce(max(c.version), 0) + 1 into next_version
    from public.collab_contribution_versions c where c.request_id = p_request_id;
  new_path := 'contributions/' || p_request_id::text || '/' || next_version::text || '-' || new_id::text;
  insert into public.collab_contribution_versions(id,request_id,version,storage_path,original_filename,mime_type,file_size,notes,uploaded_by_role,uploaded_by)
    values(new_id,p_request_id,next_version,new_path,p_original_filename,p_mime_type,p_file_size,coalesce(p_notes,''),'collaborator',p_uploaded_by);
  return query select new_id,next_version,new_path;
end $$;
revoke all on function public.reserve_collab_contribution_version(uuid,text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.reserve_collab_contribution_version(uuid,text,text,bigint,text,text) to service_role;

create table if not exists public.collab_workspace_activity (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.collaboration_requests(id) on delete cascade,
  actor_role text not null check (actor_role in ('admin','collaborator','system')),
  actor_name text not null,
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists collab_workspace_activity_request_idx on public.collab_workspace_activity(request_id, created_at desc);

create table if not exists public.collab_deadline_extensions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.collaboration_requests(id) on delete cascade,
  previous_deadline date,
  proposed_deadline date not null,
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  proposed_by text not null,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists collab_deadline_extensions_request_idx on public.collab_deadline_extensions(request_id, created_at desc);

alter table public.collab_demo_versions enable row level security;
alter table public.collab_demo_shares enable row level security;
alter table public.collab_feedback enable row level security;
alter table public.collab_feedback_replies enable row level security;
alter table public.collab_contribution_versions enable row level security;
alter table public.collab_workspace_activity enable row level security;
alter table public.collab_deadline_extensions enable row level security;
revoke all on public.collab_demo_versions, public.collab_demo_shares, public.collab_feedback,
  public.collab_feedback_replies, public.collab_contribution_versions,
  public.collab_workspace_activity, public.collab_deadline_extensions from anon, authenticated;
grant all on public.collab_demo_versions, public.collab_demo_shares, public.collab_feedback,
  public.collab_feedback_replies, public.collab_contribution_versions,
  public.collab_workspace_activity, public.collab_deadline_extensions to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('collaboration-workspace','collaboration-workspace',false,157286400,
  array['audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/m4a','audio/x-m4a','audio/aac','audio/flac','application/octet-stream','text/plain','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=157286400,
  allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "collaboration workspace service access" on storage.objects;
create policy "collaboration workspace service access" on storage.objects
  for all to service_role using(bucket_id='collaboration-workspace')
  with check(bucket_id='collaboration-workspace');
