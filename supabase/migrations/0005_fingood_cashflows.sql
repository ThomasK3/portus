-- Fingood external cash flows: real deposits from / withdrawals to your bank.
-- These are the only "new capital"; reinvesting returned principal is internal and
-- is NOT recorded here. Fingood value = deposits + interest received − withdrawals.
create table if not exists fingood_cashflows (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,        -- 'deposit' | 'withdrawal'
  amount      numeric not null,     -- CZK, positive
  occurred_at date not null,
  note        text,
  created_at  timestamptz not null default now()
);

alter table fingood_cashflows enable row level security;
create policy fingood_cashflows_authenticated_all on fingood_cashflows
  for all to authenticated using (true) with check (true);
