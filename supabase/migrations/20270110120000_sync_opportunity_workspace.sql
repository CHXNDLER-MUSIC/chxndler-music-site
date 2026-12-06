-- Extend the existing Sync records into a unified opportunity workspace.
-- Existing productions, opportunities, contacts, and pitches remain intact.
alter table public.sync_opportunities
  add column if not exists opportunity_type text,
  add column if not exists opportunity_stage text,
  add column if not exists submission_method text,
  add column if not exists submission_guidelines text,
  add column if not exists musical_preferences jsonb,
  add column if not exists research_sources jsonb;

alter table public.sync_productions
  add column if not exists opportunity_stage text,
  add column if not exists submission_method text,
  add column if not exists submission_guidelines text,
  add column if not exists musical_preferences jsonb,
  add column if not exists research_sources jsonb;

alter table public.sync_pitches
  add column if not exists sync_opportunity_id uuid references public.sync_opportunities(id) on delete set null;
alter table public.sync_pitches drop constraint if exists sync_pitch_production_type_check;
alter table public.sync_pitches add constraint sync_pitch_production_type_check check (
  (pitch_type = 'project' and (production_id is not null or sync_opportunity_id is not null)) or
  (pitch_type = 'catalog' and production_id is null)
);

create table if not exists public.sync_opportunity_contacts (
  opportunity_id uuid not null references public.sync_opportunities(id) on delete cascade,
  contact_id uuid not null references public.marketing_contacts(id) on delete cascade,
  relationship text,
  created_at timestamptz not null default now(),
  primary key (opportunity_id, contact_id)
);

create index if not exists sync_opportunity_contacts_contact_idx
  on public.sync_opportunity_contacts(contact_id);
create index if not exists sync_opportunities_type_idx
  on public.sync_opportunities(opportunity_type, status);
create index if not exists sync_pitches_opportunity_idx
  on public.sync_pitches(sync_opportunity_id) where sync_opportunity_id is not null;

-- Preserve the legacy single contact association as an equivalent M:N link.
insert into public.sync_opportunity_contacts (opportunity_id, contact_id, relationship)
select id, contact_id, 'Existing linked contact'
from public.sync_opportunities
where contact_id is not null
on conflict (opportunity_id, contact_id) do nothing;

-- Catalog submission leads are classified only where their existing name makes
-- that intent explicit. Other historic records remain unclassified.
update public.sync_opportunities
set opportunity_type = 'catalog'
where opportunity_type is null
  and project_name ilike 'catalog submission%';

alter table public.sync_opportunity_contacts enable row level security;
revoke all on public.sync_opportunity_contacts from anon, authenticated;
grant all on public.sync_opportunity_contacts to service_role;

comment on table public.sync_opportunity_contacts is
  'Many-to-many links between general sync opportunities and existing industry contacts.';
comment on column public.sync_opportunities.opportunity_stage is
  'Research Lead, Catalog Introduction, Open Brief, or Closed; null means not classified.';
comment on column public.sync_productions.opportunity_stage is
  'Research Lead, Open Brief, or Closed; null means not classified.';
