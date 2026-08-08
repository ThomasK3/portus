-- Real estate: date the investment started (for the history chart line).
alter table real_estate add column if not exists invested_at date;
