-- Add HOW TO LOVE to the public Open for Collab catalog.
update public.songs
set ready_for_collab = true,
    collaboration_enabled = true
where slug = 'how-to-love';
