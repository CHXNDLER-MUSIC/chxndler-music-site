-- SOMEBODY TOO remains visible in the unreleased CHXNDLER catalog but is not
-- currently available for collaboration requests.
update public.songs
set ready_for_collab = false,
    collaboration_enabled = false
where slug = 'somebody-too';
