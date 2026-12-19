-- Let expenses be filed under Performance. Existing expenses are not changed.
alter table public.finance_records drop constraint if exists finance_records_category_check;
alter table public.finance_records add constraint finance_records_category_check
  check (category in ('Software','Merch','Performance','Advertising'));
