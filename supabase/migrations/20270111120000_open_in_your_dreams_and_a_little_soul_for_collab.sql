-- Add these existing songs to the public Open for Collab catalog.
update public.songs
set ready_for_collab = true,
    collaboration_enabled = true
where upper(trim(title)) in ('IN YOUR DREAMS', 'A LITTLE SOUL');
