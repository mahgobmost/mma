-- The pages the brief generator built, kept for two reasons: the same brief is not paid for twice,
-- and the day's generations are what the allowance is counted from.
--
-- `options` is exactly what the editor stores for a page (order, values, instances), so a cached
-- answer is applied to the canvas without a second shape to keep in step.
begin;

create table if not exists landing_brief_generations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  cache_key text not null,
  options jsonb not null,
  placeholders jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  notes jsonb not null default '[]'::jsonb,
  model text,
  created_at timestamptz not null default now(),
  unique (workspace_id, cache_key)
);

create index if not exists landing_brief_generations_day_idx
  on landing_brief_generations (workspace_id, created_at desc);

alter table landing_brief_generations enable row level security;

drop policy if exists landing_brief_generations_all on landing_brief_generations;
create policy landing_brief_generations_all on landing_brief_generations
  for all using (true) with check (true);

commit;
