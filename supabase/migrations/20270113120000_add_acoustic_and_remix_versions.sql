-- Add nine new versions of existing songs: eight acoustic versions and one remix.
--
-- Follows the existing version conventions:
--   * title  = '<ORIGINAL TITLE> (ACOUSTIC)' / '(REMIX)', slug = '<original-slug>-acoustic' / '-remix'
--   * song_composition_variants links each version to its original's composition.
--     The original's songwriting credits and publishing splits (song_composition_details
--     and song_detail_contributors with recording_key 'composition') are read through
--     this link by the Song Details API, so they are shared, not copied.
--   * element, meaning, category and live_one_liner are copied from the original.
--     The original's live_intro is not copied, because existing acoustic versions
--     have their own.
--
-- Not copied: release dates, ISRCs, BPM, key, capo or chord shape, genres, artwork,
-- audio, streaming or video links, card rows, or completed production stages.
-- Every new version starts with all production stages false and no release date,
-- so no release schedule changes.
--
-- Tasks come from the existing triggers on public.songs that fire after insert:
-- the production, cover art, Canvas, Sky, CHXNDLER Card (plus its four card steps),
-- music video and content checklist tasks. This file inserts no tasks directly.
-- The triggers use ON CONFLICT (song_id, title), and a song that already exists is
-- skipped here, so running this file again creates no duplicate songs or tasks.
--
-- Existing songs are only read. Nothing in this file updates or deletes rows.
begin;

create temporary table new_song_versions (
  original_slug text not null,
  version_title text not null,
  version_slug text not null primary key
) on commit drop;

insert into new_song_versions (original_slug, version_title, version_slug) values
  ('bad-idea',               'BAD IDEA (ACOUSTIC)',                'bad-idea-acoustic'),
  ('copycat',                'COPYCAT (ACOUSTIC)',                 'copycat-acoustic'),
  ('in-your-dreams',         'IN YOUR DREAMS (ACOUSTIC)',          'in-your-dreams-acoustic'),
  ('like-this',              'LIKE THIS (ACOUSTIC)',               'like-this-acoustic'),
  ('love-me',                'LOVE ME (REMIX)',                    'love-me-remix'),
  ('play-house',             'PLAY HOUSE (ACOUSTIC)',              'play-house-acoustic'),
  ('somebody-to-love',       'SOMEBODY TO LOVE (ACOUSTIC)',        'somebody-to-love-acoustic'),
  ('studio',                 'STUDIO (ACOUSTIC)',                  'studio-acoustic'),
  -- The original is titled 'WHO TAUGHT YOU TO LOVE?'. Keep its '?' like
  -- 'AM I PRETTY WHEN I CRY? (ACOUSTIC)' does.
  ('who-taught-you-to-love', 'WHO TAUGHT YOU TO LOVE? (ACOUSTIC)', 'who-taught-you-to-love-acoustic');

-- Stop before inserting anything if an original is missing.
do $$
declare
  missing text;
begin
  select string_agg(v.original_slug, ', ' order by v.original_slug) into missing
  from new_song_versions v
  where not exists (select 1 from public.songs s where s.slug = v.original_slug);
  if missing is not null then
    raise exception 'Original song(s) not found: %', missing;
  end if;
end;
$$;

-- Insert only the versions whose slug or title is not already in use. Compare
-- titles case-insensitively and treat curly and straight apostrophes as equal.
-- Each insert fires the song workflow triggers that create its tasks.
-- Link each new version to its original's composition. If an original is itself
-- linked to another composition, follow that link. Only rows inserted here get
-- a link, so existing songs are never changed.
with inserted as (
insert into public.songs (
  title, slug, is_released, collaboration_enabled, element, meaning, category,
  live_one_liner, production_stages, release_date, bpm, musical_key, capo_fret, chord_shape
)
select
  v.version_title,
  v.version_slug,
  false,
  false,
  original.element,
  coalesce(original.meaning, ''),
  coalesce(original.category, ''),
  original.live_one_liner,
  jsonb_build_object(
    'concept', false, 'instrumental', false, 'lyrics', false, 'write', false,
    'recorded', false, 'record', false, 'mixed', false, 'mix', false,
    'mastered', false, 'released', false, 'cover_art', false, 'spotify_canvas', false,
    'sky', false, 'chxndler_card', false, 'music_video', false, 'karaoke', false
  ),
  null,
  null,
  '',
  null,
  null
from new_song_versions v
join public.songs original on original.slug = v.original_slug
where not exists (
  select 1 from public.songs existing
  where existing.slug = v.version_slug
     or upper(replace(existing.title, '’', '''')) = upper(replace(v.version_title, '’', ''''))
)
returning id, slug
)
insert into public.song_composition_variants (song_id, composition_song_id)
select inserted.id, coalesce(original_link.composition_song_id, original.id)
from inserted
join new_song_versions v on v.version_slug = inserted.slug
join public.songs original on original.slug = v.original_slug
left join public.song_composition_variants original_link on original_link.song_id = original.id
on conflict (song_id) do nothing;

-- Check that all nine versions exist under their expected slugs. A version
-- title already used under a different slug stops the migration and rolls it
-- back, rather than leaving a partial set.
do $$
declare
  song_count integer;
begin
  select count(*) into song_count
  from new_song_versions v join public.songs s on s.slug = v.version_slug;
  if song_count <> 9 then
    raise exception 'Expected 9 song versions, found %. A version title may already exist under a different slug.', song_count;
  end if;
end;
$$;

commit;
