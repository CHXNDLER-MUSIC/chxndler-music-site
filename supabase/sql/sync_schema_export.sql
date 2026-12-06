-- One-query schema export for the Sync workspace.
-- Run in the Supabase SQL editor and copy the single JSON result.
with relevant_tables(table_name) as (
  values
    ('sync_opportunities'), ('sync_productions'), ('sync_production_contacts'),
    ('sync_opportunity_contacts'), ('sync_placements'), ('sync_pitches'),
    ('sync_pitch_songs'), ('sync_catalog_songs'), ('sync_pitch_responses'),
    ('sync_ideas'), ('marketing_contacts'), ('industry_companies'), ('songs'),
    ('outreach_records'), ('follow_up_tasks')
), existing_tables as (
  select c.oid, n.nspname as schema_name, c.relname as table_name, c.relrowsecurity as row_level_security
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join relevant_tables r on r.table_name = c.relname
  where n.nspname = 'public' and c.relkind in ('r','p')
)
select jsonb_pretty(jsonb_build_object(
  'schema', 'public',
  'generated_at', now(),
  'tables', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', t.table_name,
      'row_level_security', t.row_level_security,
      'columns', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', a.attname,
          'type', pg_catalog.format_type(a.atttypid, a.atttypmod),
          'nullable', not a.attnotnull,
          'default', pg_get_expr(d.adbin, d.adrelid),
          'identity', a.attidentity,
          'generated', a.attgenerated,
          'comment', col_description(a.attrelid, a.attnum)
        ) order by a.attnum)
        from pg_attribute a
        left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
        where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
      ), '[]'::jsonb),
      'constraints', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', con.conname,
          'type', case con.contype when 'p' then 'primary_key' when 'f' then 'foreign_key' when 'u' then 'unique' when 'c' then 'check' when 'x' then 'exclusion' else con.contype::text end,
          'definition', pg_get_constraintdef(con.oid, true),
          'referenced_table', case when con.contype = 'f' then con.confrelid::regclass::text end,
          'validated', con.convalidated
        ) order by con.contype, con.conname)
        from pg_constraint con where con.conrelid = t.oid
      ), '[]'::jsonb),
      'indexes', coalesce((
        select jsonb_agg(jsonb_build_object('name', i.indexrelid::regclass::text, 'definition', pg_get_indexdef(i.indexrelid)) order by i.indexrelid::regclass::text)
        from pg_index i where i.indrelid = t.oid
      ), '[]'::jsonb),
      'triggers', coalesce((
        select jsonb_agg(jsonb_build_object('name', tr.tgname, 'definition', pg_get_triggerdef(tr.oid, true)) order by tr.tgname)
        from pg_trigger tr where tr.tgrelid = t.oid and not tr.tgisinternal
      ), '[]'::jsonb)
    ) order by t.table_name)
    from existing_tables t
  ), '[]'::jsonb)
));
