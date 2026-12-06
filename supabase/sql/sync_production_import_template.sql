-- Bulk-import sync productions after applying
-- 20270109120000_sync_project_and_catalog_pitches.sql.
-- Populate the temp table from a CSV/JSON import in your SQL client. Keep
-- unknown fields NULL; match by source_url or external_id, never title alone.
create temporary table sync_production_import (
  external_id text,
  title text not null,
  production_type text,
  organization text,
  description text,
  source_url text,
  soundtrack_references jsonb,
  research_notes text
) on commit drop;

-- Example bulk source:
-- insert into sync_production_import (external_id,title,production_type,organization,source_url,soundtrack_references)
-- values ('imdb:tt1234567','Example Production','Film','Example Studio','https://official.example/production','[{"track":"Title as documented","artist":"Artist as documented","source_url":"https://official.example/credits"}]');

-- Contacts can be imported into the existing marketing_contacts directory.
-- Stable source_key is preferred; verified email is the fallback identity.
create temporary table sync_contact_import (
  source_key text,
  first_name text,
  last_name text,
  email text,
  phone text,
  organization text,
  role_title text,
  source_url text,
  research_notes text
) on commit drop;
-- insert into sync_contact_import (source_key,first_name,last_name,email,organization,role_title,source_url)
-- values ('research:vendor:contact-42','Name as sourced','Surname as sourced','person@example.com','Company','Music Supervisor','https://official.example/bio');

update public.marketing_contacts contact
set first_name = coalesce(nullif(import.first_name,''), contact.first_name),
    last_name = coalesce(nullif(import.last_name,''), contact.last_name),
    email = coalesce(nullif(import.email,''), contact.email),
    phone = coalesce(nullif(import.phone,''), contact.phone),
    venue = coalesce(nullif(import.organization,''), contact.venue),
    role_title = coalesce(nullif(import.role_title,''), contact.role_title),
    curator_data_source = coalesce(nullif(import.source_url,''), contact.curator_data_source),
    research_notes = coalesce(nullif(import.research_notes,''), contact.research_notes),
    import_source_key = coalesce(nullif(import.source_key,''), contact.import_source_key),
    updated_at = now()
from sync_contact_import import
where (import.source_key is not null and import.source_key <> '' and contact.import_source_key = import.source_key)
   or (import.email is not null and import.email <> '' and lower(contact.email) = lower(import.email));

insert into public.marketing_contacts (first_name,last_name,email,phone,venue,role_title,curator_data_source,research_notes,import_source_key)
select nullif(import.first_name,''), nullif(import.last_name,''), nullif(import.email,''), nullif(import.phone,''),
       nullif(import.organization,''), nullif(import.role_title,''), nullif(import.source_url,''),
       nullif(import.research_notes,''), nullif(import.source_key,'')
from sync_contact_import import
where not exists (
  select 1 from public.marketing_contacts contact
  where (import.source_key is not null and import.source_key <> '' and contact.import_source_key = import.source_key)
     or (import.email is not null and import.email <> '' and lower(contact.email) = lower(import.email))
)
on conflict do nothing;

update public.sync_productions target
set title = source.title,
    production_type = coalesce(nullif(source.production_type,''), target.production_type),
    organization = coalesce(nullif(source.organization,''), target.organization),
    description = coalesce(nullif(source.description,''), target.description),
    source_url = coalesce(nullif(source.source_url,''), target.source_url),
    external_id = coalesce(nullif(source.external_id,''), target.external_id),
    soundtrack_references = coalesce(source.soundtrack_references, target.soundtrack_references),
    research_notes = coalesce(nullif(source.research_notes,''), target.research_notes),
    updated_at = now()
from sync_production_import source
where (source.external_id is not null and source.external_id <> '' and target.external_id = source.external_id)
   or (source.source_url is not null and source.source_url <> '' and target.source_url = source.source_url);

insert into public.sync_productions (title, production_type, organization, description, source_url, external_id, soundtrack_references, research_notes)
select source.title, nullif(source.production_type,''), nullif(source.organization,''),
       nullif(source.description,''), nullif(source.source_url,''), nullif(source.external_id,''), source.soundtrack_references, nullif(source.research_notes,'')
from sync_production_import source
on conflict do nothing;

-- The preceding insert is protected against duplicate identities by the
-- partial unique indexes. Rows without either identity are retained as
-- separate records because names alone are not reliable identifiers.
/*
where not exists (
  select 1 from public.sync_productions target
  where (source.external_id is not null and source.external_id <> '' and target.external_id = source.external_id)
     or (source.source_url is not null and source.source_url <> '' and target.source_url = source.source_url)
);
*/

-- Associate imported production/contact IDs only when the source supports the
-- relationship. This table is many-to-many and repeated inserts are safe.
-- insert into public.sync_production_contacts (production_id, contact_id, relationship, source_url, verified_at)
-- values ('<production-uuid>', '<existing-marketing-contact-uuid>', 'Music supervisor', 'https://official.example/credits', null)
-- on conflict (production_id, contact_id) do update
-- set relationship = coalesce(excluded.relationship, sync_production_contacts.relationship),
--     source_url = coalesce(excluded.source_url, sync_production_contacts.source_url),
--     verified_at = coalesce(excluded.verified_at, sync_production_contacts.verified_at);
