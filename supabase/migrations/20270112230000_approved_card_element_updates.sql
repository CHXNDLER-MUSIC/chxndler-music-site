-- Approved element and power-description updates (2026-12-17). Every version of
-- a song (acoustic, remix, alternate) gets the same values. Safe to re-run.
begin;

create temporary table approved_elements (title text primary key, element text not null) on commit drop;
insert into approved_elements values
  ('AM I PRETTY WHEN I CRY?', 'DARKNESS'),
  ('BE MY BEE', 'DARKNESS'),
  ('BLUE', 'WATER'),
  ('EMO GIRL', 'DARKNESS'),
  ('HOME', 'WATER'),
  ('I WOULD DIE FOR YOUR LOVE', 'DARKNESS'),
  ('LOST IN BERMUDA', 'WATER'),
  ('MAKE BELIEVE', 'LIGHTNING'),
  ('STUDIO', 'LIGHTNING'),
  ('SUGAR, WE''RE GOING DOWN', 'HEART');

update public.songs as song set element = approved.element
from approved_elements as approved
where regexp_replace(replace(song.title, '’', ''''), '\s*\([^)]*\)$', '') = approved.title
  and song.element is distinct from approved.element;

update public.cards as card set element = approved.element
from approved_elements as approved
where regexp_replace(replace(card.card_name, '’', ''''), '\s*\([^)]*\)$', '') = approved.title
  and card.element is distinct from approved.element;

update public.cards as card set power_2_name = approved.name, power_2_description = approved.description
from (values
  ('ALWAYS ON MY MIND', 'Memory Loop', 'You run through my mind like a melody that never fades.'),
  ('AM I PRETTY WHEN I CRY?', 'Inner Glow', 'Breaks through insecurity, revealing a quiet, undeniable self-worth beneath the surface.'),
  ('FEELING THIS', 'Passion Fog', 'A steamy rush of emotion that clouds all logic.')
) as approved(title, name, description)
where regexp_replace(replace(card.card_name, '’', ''''), '\s*\([^)]*\)$', '') = approved.title
  and (card.power_2_name, card.power_2_description) is distinct from (approved.name, approved.description);

commit;
