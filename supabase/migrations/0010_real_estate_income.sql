-- Recurring monthly cashflow from real estate. Income is fixed rent; expenses vary
-- month to month, so they're optional (default 0) and treated as a rough estimate.
alter table real_estate
  add column if not exists monthly_income_czk   numeric not null default 0,
  add column if not exists monthly_expenses_czk numeric not null default 0;
