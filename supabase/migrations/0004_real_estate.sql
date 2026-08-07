-- Real estate — just a value the user maintains, folded into the portfolio total
-- and allocation. No market data, no derived metrics.
create table if not exists real_estate (
  id         uuid primary key default gen_random_uuid(),
  name       text,
  value_czk  numeric not null,
  note       text,
  created_at timestamptz not null default now()
);

alter table real_estate enable row level security;
create policy real_estate_authenticated_all on real_estate
  for all to authenticated using (true) with check (true);

alter table portfolio_snapshots add column if not exists real_estate_value_czk numeric not null default 0;
