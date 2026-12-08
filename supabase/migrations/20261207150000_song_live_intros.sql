alter table public.songs
  add column if not exists live_one_liner text,
  add column if not exists live_intro text;

comment on column public.songs.live_one_liner is
  'Artist-written one-sentence spoken introduction for live performances.';
comment on column public.songs.live_intro is
  'Artist-written full spoken introduction for live performances.';
