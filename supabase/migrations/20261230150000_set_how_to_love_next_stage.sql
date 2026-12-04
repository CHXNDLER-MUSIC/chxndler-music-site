-- HOW TO LOVE has completed its concept, lyrics, and recording stages; mixing is next.
update public.songs
set workflow_stage = 'Mixing',
    production_tracking_started = true,
    production_progress_verified = true,
    production_stages = coalesce(production_stages, '{}'::jsonb) || '{"concept": true}'::jsonb
where slug = 'how-to-love';
