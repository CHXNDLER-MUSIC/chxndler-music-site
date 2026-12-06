-- Playlist profile fields for externally researched artist references and
-- optional curator quality assessments. Unknown stays NULL.
alter table public.playlists
  add column if not exists description_mentioned_artists text[],
  add column if not exists playlist_quality text,
  add column if not exists bot_risk text;

-- Preserve descriptions stored in legacy/import columns by copying them into
-- the canonical field only when it is currently empty. The source columns stay.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'playlists' and column_name = 'description'
  ) then
    execute $sql$
      update public.playlists
      set playlist_description = nullif(trim(description), '')
      where nullif(trim(coalesce(playlist_description, '')), '') is null
        and nullif(trim(coalesce(description, '')), '') is not null
    $sql$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'playlists'
      and column_name = 'playlistsupply_raw' and data_type = 'jsonb'
  ) then
    execute $sql$
      update public.playlists
      set playlist_description = nullif(trim(playlistsupply_raw ->> 'description'), '')
      where nullif(trim(coalesce(playlist_description, '')), '') is null
        and nullif(trim(coalesce(playlistsupply_raw ->> 'description', '')), '') is not null
    $sql$;
  end if;
end $$;

comment on column public.playlists.description_mentioned_artists is
  'Artist names explicitly mentioned in playlist description research; not confirmed track membership.';
comment on column public.playlists.featured_artists is
  'Confirmed artists represented by tracks in the playlist. Do not populate from cover artwork or description mentions.';
comment on column public.playlists.playlist_quality is
  'Optional manually researched quality assessment. NULL means unknown.';
comment on column public.playlists.bot_risk is
  'Optional manually researched bot risk assessment. NULL means unknown.';
