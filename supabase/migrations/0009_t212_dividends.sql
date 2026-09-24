-- Individual T212 dividend payments (ticker, amount, date). Previously only the
-- running total was kept on t212_account; storing each payment gives the cashflow
-- view real dated income. Synced from T212 /history/dividends (no stable API id →
-- natural key for idempotent upsert).
create table if not exists t212_dividends (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ticker          text not null,
  amount          numeric not null,        -- in the account currency
  currency        text not null,
  quantity        numeric,
  gross_per_share numeric,
  paid_on         date not null,
  created_at      timestamptz not null default now(),
  unique (user_id, ticker, paid_on, amount)
);

alter table t212_dividends enable row level security;

create policy t212_dividends_owner on t212_dividends
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists t212_dividends_paid_idx on t212_dividends (user_id, paid_on);
