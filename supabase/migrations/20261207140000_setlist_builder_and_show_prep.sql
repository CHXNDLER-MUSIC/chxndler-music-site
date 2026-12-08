create table if not exists public.show_setlists (
  id uuid primary key default gen_random_uuid(),
  share_token uuid not null default gen_random_uuid() unique,
  share_enabled boolean not null default true,
  show_date date,
  venue text not null default '',
  address text not null default '',
  doors_time text not null default '',
  show_start_time text not null default '',
  chxndler_set_time text not null default '',
  booking_confirmed boolean not null default false,
  songs jsonb not null default '[]'::jsonb,
  opening_intro text not null default '',
  closing_line text not null default '',
  checklist jsonb not null default '[]'::jsonb,
  source_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists show_setlists_date_idx on public.show_setlists(show_date);
alter table public.show_setlists enable row level security;
revoke all on public.show_setlists from anon, authenticated;
grant all on public.show_setlists to service_role;

create table if not exists public.show_prep_defaults (
  id boolean primary key default true check (id),
  tasks jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.show_prep_defaults enable row level security;
revoke all on public.show_prep_defaults from anon, authenticated;
grant all on public.show_prep_defaults to service_role;
