-- New songs: "Create vertical cover art image" is Spotify Canvas and
-- "Create horizontal cover art image" is Sky. Existing tasks were already
-- updated. Only the canvas and sky title rules changed. Safe to re-run.
create or replace function public.infer_song_task_subcategory(task_title text, workflow_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when workflow_key like 'card_step_%' then 'card'
    when workflow_key in ('cover_art', 'card', 'sky', 'canvas', 'music_video', 'distribution') then workflow_key
    when workflow_key in ('instrumental', 'lyrics', 'recorded', 'mix', 'mixed') then 'production'
    when task_title ~* '^(create spotify canvas|(create|animate) vertical cover art)( |$)' then 'canvas'
    when task_title ~* '^(create sky|create horizontal cover art|animate horizontal cover art for sky)( |$)' then 'sky'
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
