-- Fill missing song elements and correct PLAYDOUGH from the approved master
-- catalog. Versions inherit the original song's element. Safe to re-run.
update public.songs as song set element = approved.element
from (values
  ('A LITTLE SOUL', 'HEART'),
  ('ALMOST HUMAN', 'HEART'),
  ('BAD IDEA', 'DARKNESS'),
  ('CHUCKS ON', 'LIGHTNING'),
  ('COPYCAT', 'LIGHTNING'),
  ('DON''T EAT THE HOMIES', 'HEART'),
  ('I''M ON VACATION', 'WATER'),
  ('LIKE THIS', 'LIGHTNING'),
  ('LOVE AT FIRST SWIPE', 'LIGHTNING'),
  ('MY MOM THINKS I''M FAMOUS', 'HEART'),
  ('PLAY HOUSE', 'HEART'),
  ('PLAYDOUGH', 'DARKNESS'),
  ('SOMEBODY TOO', 'HEART'),
  ('WHO TAUGHT YOU TO LOVE?', 'HEART'),
  ('WOW NO COW', 'LIGHTNING')
) as approved(title, element)
where regexp_replace(replace(song.title, '’', ''''), '\s*\([^)]*\)$', '') = approved.title
  and song.element is distinct from approved.element;
