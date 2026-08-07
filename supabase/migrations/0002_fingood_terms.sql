-- Fingood: switch to project id + term-in-months model, derive interest/principal
-- automatically from loan params (spec revision). Old columns (borrower,
-- maturity_date, collateral_type) are kept nullable but no longer used by the form.
alter table fingood_loans add column if not exists project_id text;
alter table fingood_loans add column if not exists term_months integer;
