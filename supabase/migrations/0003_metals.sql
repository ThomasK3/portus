-- Precious metals holdings. Recorded purchases of physical metal (coins/bars).
-- Valued at cost (purchase price) in CZK for now; a live spot price can be layered
-- on later via quote_cache, same as crypto.
create table if not exists metal_holdings (
  id             uuid primary key default gen_random_uuid(),
  metal          text not null,          -- 'gold' | 'silver' | 'platinum' | 'palladium'
  description    text,                    -- e.g. '1oz Krugerrand'
  weight_g       numeric not null,        -- grams
  purchase_price numeric not null,        -- total paid, in `currency`
  currency       text not null default 'CZK',
  purchased_at   date not null,
  note           text,
  created_at     timestamptz not null default now()
);

alter table metal_holdings enable row level security;
create policy metal_holdings_authenticated_all on metal_holdings
  for all to authenticated using (true) with check (true);

-- Metals contribution to the daily snapshot.
alter table portfolio_snapshots add column if not exists metals_value_czk numeric not null default 0;
