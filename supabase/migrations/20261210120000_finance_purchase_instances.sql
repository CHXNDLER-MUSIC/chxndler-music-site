create table if not exists public.finance_purchase_instances (
  id uuid primary key default gen_random_uuid(),
  finance_record_id uuid not null references public.finance_records(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 0),
  purchased_on date,
  quantity integer check (quantity is null or quantity >= 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists finance_purchase_instances_record_idx
  on public.finance_purchase_instances(finance_record_id, purchased_on);
alter table public.finance_purchase_instances enable row level security;
revoke all on public.finance_purchase_instances from anon, authenticated;
grant all on public.finance_purchase_instances to service_role;
