-- Trading 212 account summary (single row), refreshed on sync from
-- /equity/account/cash + /equity/account/info. Authoritative account value.
create table if not exists t212_account (
  id              smallint primary key default 1,
  currency        text,
  total           numeric,
  free            numeric,
  invested        numeric,
  ppl             numeric,   -- unrealised P/L
  result          numeric,   -- realised P/L
  blocked         numeric,
  pie_cash        numeric,
  dividends_total numeric not null default 0,
  updated_at      timestamptz not null default now(),
  constraint t212_account_singleton check (id = 1)
);

alter table t212_account enable row level security;
create policy t212_account_authenticated_all on t212_account
  for all to authenticated using (true) with check (true);
