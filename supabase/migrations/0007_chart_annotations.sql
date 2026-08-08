-- Dashboard chart annotations: mark a period (or a single day) with a note.
create table if not exists chart_annotations (
  id         uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date   date,            -- null = single day
  note       text not null,
  created_at timestamptz not null default now()
);

alter table chart_annotations enable row level security;
create policy chart_annotations_authenticated_all on chart_annotations
  for all to authenticated using (true) with check (true);
