-- Typed, nullable targeting fields allow safe bulk SQL updates while retaining
-- the existing song/recording key and legacy JSON profile for compatibility.
alter table public.song_targeting_profiles
  add column if not exists subgenres text[],
  add column if not exists similar_artists text[],
  add column if not exists similar_songs text[],
  add column if not exists production_style text,
  add column if not exists instrumentation text[],
  add column if not exists vocal_characteristics text[],
  add column if not exists energy_level text,
  add column if not exists danceability text,
  add column if not exists tempo_feel text,
  add column if not exists moods text[],
  add column if not exists lyrical_themes text[],
  add column if not exists song_background text,
  add column if not exists unique_selling_point text,
  add column if not exists target_playlist_categories text[],
  add column if not exists playlist_search_keywords text[],
  add column if not exists listening_occasions text[],
  add column if not exists seasonal_relevance text[],
  add column if not exists target_audience text,
  add column if not exists geographic_relevance text[],
  add column if not exists playlist_exclusions text[];

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'song_targeting_profiles_energy_level_check') then
    alter table public.song_targeting_profiles add constraint song_targeting_profiles_energy_level_check check (energy_level is null or energy_level in ('Low','Medium','High'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'song_targeting_profiles_danceability_check') then
    alter table public.song_targeting_profiles add constraint song_targeting_profiles_danceability_check check (danceability is null or danceability in ('Low','Medium','High'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'song_targeting_profiles_tempo_feel_check') then
    alter table public.song_targeting_profiles add constraint song_targeting_profiles_tempo_feel_check check (tempo_feel is null or tempo_feel in ('Slow','Midtempo','Fast'));
  end if;
end $$;

create or replace function pg_temp.targeting_text_array(value jsonb)
returns text[] language sql immutable as $$
  select case
    when value is null or value = 'null'::jsonb then null
    when jsonb_typeof(value) = 'array' then array(select jsonb_array_elements_text(value))
    when jsonb_typeof(value) = 'string' then array(select trim(part) from regexp_split_to_table(value #>> '{}', '[,;|]') as tokens(part) where trim(part) <> '')
    else null
  end
$$;

-- Preserve the JSON document and copy recognized legacy values into typed
-- columns. The UI reads typed values first, then legacy aliases as fallback.
update public.song_targeting_profiles set
  subgenres = coalesce(subgenres, pg_temp.targeting_text_array(profile->'subgenres')),
  similar_artists = coalesce(similar_artists, pg_temp.targeting_text_array(profile->'similar_artists')),
  similar_songs = coalesce(similar_songs, pg_temp.targeting_text_array(profile->'similar_songs')),
  production_style = coalesce(production_style, nullif(profile->>'production_style',''), nullif(profile->>'sound_production','')),
  instrumentation = coalesce(instrumentation, pg_temp.targeting_text_array(profile->'instrumentation')),
  vocal_characteristics = coalesce(vocal_characteristics, pg_temp.targeting_text_array(profile->'vocal_characteristics')),
  energy_level = coalesce(energy_level, case lower(profile->>'energy_level') when 'low' then 'Low' when 'medium' then 'Medium' when 'high' then 'High' end),
  danceability = coalesce(danceability, case lower(profile->>'danceability') when 'low' then 'Low' when 'medium' then 'Medium' when 'high' then 'High' end),
  tempo_feel = coalesce(tempo_feel, case lower(profile->>'tempo_feel') when 'slow' then 'Slow' when 'midtempo' then 'Midtempo' when 'fast' then 'Fast' end),
  moods = coalesce(moods, pg_temp.targeting_text_array(profile->'moods')),
  lyrical_themes = coalesce(lyrical_themes, pg_temp.targeting_text_array(profile->'lyrical_themes')),
  song_background = coalesce(song_background, nullif(profile->>'song_background','')),
  unique_selling_point = coalesce(unique_selling_point, nullif(profile->>'unique_selling_point','')),
  target_playlist_categories = coalesce(target_playlist_categories, pg_temp.targeting_text_array(profile->'target_playlist_categories'), pg_temp.targeting_text_array(profile->'playlist_categories')),
  playlist_search_keywords = coalesce(playlist_search_keywords, pg_temp.targeting_text_array(profile->'playlist_search_keywords')),
  listening_occasions = coalesce(listening_occasions, pg_temp.targeting_text_array(profile->'listening_occasions')),
  seasonal_relevance = coalesce(seasonal_relevance, pg_temp.targeting_text_array(profile->'seasonal_relevance')),
  target_audience = coalesce(target_audience, nullif(profile->>'target_audience','')),
  geographic_relevance = coalesce(geographic_relevance, pg_temp.targeting_text_array(profile->'geographic_relevance')),
  playlist_exclusions = coalesce(playlist_exclusions, pg_temp.targeting_text_array(profile->'playlist_exclusions'));

-- Primary genre already exists on public.songs. Carry forward only legacy
-- profile values where the canonical song field is empty.
update public.songs as song
set genre = profile.profile->>'primary_genre'
from public.song_targeting_profiles as profile
where profile.song_id = song.id
  and coalesce(nullif(trim(song.genre), ''), '') = ''
  and nullif(trim(profile.profile->>'primary_genre'), '') is not null;
