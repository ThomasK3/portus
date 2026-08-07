-- Portus — investment dashboard schema (spec §3)
-- Single-user app. RLS is enabled on every table; any authenticated user has full
-- access. Sync/cron routes use the service-role key and bypass RLS entirely.

create extension if not exists "pgcrypto";

-- === Trades: manual + synced (T212, Coinmate) =============================
create table if not exists trades (
  id           uuid primary key default gen_random_uuid(),
  source       text not null,            -- 't212' | 'coinmate' | 'manual'
  external_id  text,                     -- API id, for dedup
  symbol       text not null,            -- 'AAPL', 'BTC', 'VWCE'
  asset_class  text not null,            -- 'equity' | 'etf' | 'crypto'
  side         text not null,            -- 'buy' | 'sell'
  quantity     numeric not null,
  price        numeric not null,         -- per unit, in `currency`
  currency     text not null,            -- 'USD' | 'EUR' | 'CZK'
  fee          numeric not null default 0,
  fx_rate_czk  numeric,                  -- currency->CZK rate at executed_at (frozen cost basis, spec §4)
  executed_at  timestamptz not null,
  created_at   timestamptz not null default now(),
  unique (source, external_id)           -- idempotent sync
);
create index if not exists trades_symbol_idx on trades (symbol);
create index if not exists trades_executed_at_idx on trades (executed_at);

-- === Fingood P2B loans ====================================================
create table if not exists fingood_loans (
  id              uuid primary key default gen_random_uuid(),
  project_name    text not null,
  borrower        text,
  principal       numeric not null,      -- CZK
  interest_rate   numeric not null,      -- % p.a.
  invested_at     date not null,
  maturity_date   date,
  collateral_type text,
  status          text not null default 'active', -- active | repaid | default | delayed
  note            text,
  created_at      timestamptz not null default now()
);

create table if not exists fingood_payments (
  id               uuid primary key default gen_random_uuid(),
  loan_id          uuid not null references fingood_loans(id) on delete cascade,
  paid_at          date not null,
  principal_amount numeric not null default 0,
  interest_amount  numeric not null default 0
);
create index if not exists fingood_payments_loan_idx on fingood_payments (loan_id);

-- === Daily snapshots — start on day one (spec §3, most important thing) ====
create table if not exists portfolio_snapshots (
  id                   uuid primary key default gen_random_uuid(),
  taken_at             date not null unique,
  total_value_czk      numeric not null,
  t212_value_czk       numeric not null default 0,
  crypto_value_czk     numeric not null default 0,
  fingood_value_czk    numeric not null default 0,
  cash_czk             numeric not null default 0,
  total_cost_basis_czk numeric not null default 0
);

-- === Caches ===============================================================
create table if not exists quote_cache (
  symbol     text primary key,
  price      numeric not null,
  currency   text not null,
  change_pct numeric,
  market_cap numeric,
  payload    jsonb,
  fetched_at timestamptz not null default now()
);

create table if not exists fx_rates (
  date  date not null,
  base  text not null,               -- 'USD' | 'EUR'
  quote text not null default 'CZK',
  rate  numeric not null,
  primary key (date, base, quote)
);

create table if not exists sync_state (
  source         text primary key,    -- 't212' | 'coinmate'
  last_nonce     bigint,              -- Coinmate: monotonic nonce
  last_synced_at timestamptz,
  last_error     text
);

create table if not exists watchlist (
  symbol   text primary key,
  added_at timestamptz not null default now()
);

-- === RLS ==================================================================
alter table trades              enable row level security;
alter table fingood_loans       enable row level security;
alter table fingood_payments    enable row level security;
alter table portfolio_snapshots enable row level security;
alter table quote_cache         enable row level security;
alter table fx_rates            enable row level security;
alter table sync_state          enable row level security;
alter table watchlist           enable row level security;

-- Single-user app: any authenticated session gets full access.
-- (Service role bypasses RLS for cron/sync jobs.)
do $$
declare t text;
begin
  foreach t in array array[
    'trades','fingood_loans','fingood_payments','portfolio_snapshots',
    'quote_cache','fx_rates','sync_state','watchlist'
  ] loop
    execute format(
      'create policy %I on %I for all to authenticated using (true) with check (true)',
      t || '_authenticated_all', t);
  end loop;
end $$;
