-- Treat a song added with a title ending in "(ACOUSTIC)", "(REMIX)" or a named
-- remix such as "(DMVRCO Remix)" as a version of its original song.
--
-- Before insert: copy the original's element, meaning, category and
-- live_one_liner into any of those fields left empty. Nothing version-specific
-- is copied: release date, BPM, key, capo, shape, genres, links or artwork.
-- After insert: link the version to the original's composition in
-- song_composition_variants, so it shares the original's songwriting credits
-- and publishing splits.
--
-- The original is matched by its title without the suffix, ignoring case and
-- punctuation, so "WHO TAUGHT YOU TO LOVE (ACOUSTIC)" finds
-- "WHO TAUGHT YOU TO LOVE?". If no single original matches, nothing happens.
-- Existing songs are not changed.
begin;

create or replace function public.song_version_original_id(version_title text, version_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  with base as (
    select regexp_replace(
      upper(regexp_replace(version_title, '\s*\((?:[^()]*\s)?(?:acoustic|remix)\)\s*$', '', 'i')),
      '[^A-Z0-9]', '', 'g'
    ) as key
    where version_title ~* '\((?:[^()]*\s)?(?:acoustic|remix)\)\s*$'
  ), matches as (
    select song.id
    from public.songs song, base
    where song.id is distinct from version_id
      and base.key <> ''
      and regexp_replace(upper(song.title), '[^A-Z0-9]', '', 'g') = base.key
  )
  select id from matches where (select count(*) from matches) = 1;
$$;

create or replace function public.inherit_song_version_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  original public.songs%rowtype;
begin
  select * into original from public.songs
  where id = public.song_version_original_id(new.title, new.id);
  if not found then return new; end if;

  new.element := coalesce(nullif(new.element, ''), original.element);
  new.meaning := coalesce(nullif(new.meaning, ''), original.meaning, '');
  new.category := coalesce(nullif(new.category, ''), original.category, '');
  new.live_one_liner := coalesce(nullif(new.live_one_liner, ''), original.live_one_liner);
  return new;
end;
$$;

create or replace function public.link_song_version_to_original()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  original_id uuid := public.song_version_original_id(new.title, new.id);
begin
  if original_id is null then return null; end if;
  insert into public.song_composition_variants (song_id, composition_song_id)
  select new.id, coalesce(
    (select link.composition_song_id from public.song_composition_variants link where link.song_id = original_id),
    original_id
  )
  on conflict (song_id) do nothing;
  return null;
end;
$$;

drop trigger if exists inherit_song_version_fields on public.songs;
create trigger inherit_song_version_fields
before insert on public.songs
for each row execute function public.inherit_song_version_fields();

drop trigger if exists link_song_version_to_original on public.songs;
create trigger link_song_version_to_original
after insert on public.songs
for each row execute function public.link_song_version_to_original();

revoke all on function public.song_version_original_id(text, uuid) from public, anon, authenticated;
revoke all on function public.inherit_song_version_fields() from public, anon, authenticated;
revoke all on function public.link_song_version_to_original() from public, anon, authenticated;
-- Song inserts come from the admin API as service_role, which needs the lookup.
grant execute on function public.song_version_original_id(text, uuid) to service_role;

commit;
