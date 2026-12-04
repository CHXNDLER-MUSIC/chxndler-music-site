alter table public.playlist_invitation_responses
  drop constraint if exists playlist_invitation_responses_response_check;

alter table public.playlist_invitation_responses
  add constraint playlist_invitation_responses_response_check
  check (response in ('Interested', 'Tell me more', 'Not the right fit', 'Not a fit', 'Other'));
