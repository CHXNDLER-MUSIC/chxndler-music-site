-- Make the existing song available in Open for Collab without changing its
-- release status or any other song metadata.
update public.songs
set ready_for_collab = true,
    collaboration_enabled = true
where upper(trim(title)) = 'SANTA''S IN MANHATTAN';
