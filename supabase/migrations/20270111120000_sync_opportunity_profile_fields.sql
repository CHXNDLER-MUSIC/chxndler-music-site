-- Fill only profile fields that do not already exist in the sync tables.
-- Legacy notes remain untouched as the provenance record.
alter table public.sync_opportunities
  add column if not exists season text,
  add column if not exists artwork_url text,
  add column if not exists production_genre text,
  add column if not exists network text,
  add column if not exists studio text,
  add column if not exists expected_release_date text,
  add column if not exists music_lock_date date;

alter table public.sync_productions
  add column if not exists season text,
  add column if not exists artwork_url text,
  add column if not exists production_genre text,
  add column if not exists network text,
  add column if not exists studio text,
  add column if not exists expected_release_date text,
  add column if not exists music_lock_date date;

-- Extract only explicitly labeled music research; retain the original note and
-- keep the values under inferred_* keys so they never appear as verified.
update public.sync_opportunities
set musical_preferences = coalesce(musical_preferences, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
  'inferred_genres', case when notes ~* 'Inferred potential music genres:' then to_jsonb(regexp_split_to_array(trim(substring(notes from '(?im)Inferred potential music genres:\s*([^\n]+)')), '\s*,\s*')) end,
  'inferred_moods', case when notes ~* 'Inferred potential moods:' then to_jsonb(regexp_split_to_array(trim(substring(notes from '(?im)Inferred potential moods:\s*([^\n]+)')), '\s*,\s*')) end,
  'inferred_scene_types', case when notes ~* 'Inferred potential scene types:' then to_jsonb(regexp_split_to_array(trim(substring(notes from '(?im)Inferred potential scene types:\s*([^\n]+)')), '\s*,\s*')) end
))
where notes ~* 'Inferred potential (music genres|moods|scene types):';

-- Extract a structured submission method only when notes have an explicit label.
update public.sync_opportunities
set submission_method = trim(substring(notes from '(?im)Submission method:\s*([^\n.]+)'))
where coalesce(submission_method, '') = '' and notes ~* 'Submission method:';

-- Copy explicitly labeled public sources into the structured source list while
-- leaving the verbatim research notes untouched. These are unverified leads.
update public.sync_opportunities o
set research_sources = coalesce(o.research_sources, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
  'url', trim(substring(o.notes from '(?im)Production source:\s*(https?://[^[:space:]]+)')),
  'source_type', 'production_research', 'verified', false
))
where o.notes ~* 'Production source:\s*https?://'
  and not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(o.research_sources) = 'array' then o.research_sources else '[]'::jsonb end) src
    where src->>'url' = trim(substring(o.notes from '(?im)Production source:\s*(https?://[^[:space:]]+)'))
  );

update public.sync_opportunities o
set research_sources = coalesce(o.research_sources, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
  'url', trim(substring(o.notes from '(?im)Contact website:\s*(https?://[^[:space:]]+)')),
  'source_type', 'contact_research', 'verified', false
))
where o.notes ~* 'Contact website:\s*https?://'
  and not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(o.research_sources) = 'array' then o.research_sources else '[]'::jsonb end) src
    where src->>'url' = trim(substring(o.notes from '(?im)Contact website:\s*(https?://[^[:space:]]+)'))
  );

comment on column public.sync_opportunities.musical_preferences is 'Structured researched preferences; keys prefixed inferred_ are hypotheses, not documented requirements.';
comment on column public.sync_productions.musical_preferences is 'Structured researched preferences; keys prefixed inferred_ are hypotheses, not documented requirements.';
