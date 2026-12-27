-- The pages the brief generator built, kept for two reasons: the same brief is not paid for twice,
-- and the day's generations are what the allowance is counted from.
--
-- `options` is exactly what the editor stores for a page (order, values, instances), so a cached
-- answer is applied to the canvas without a second shape to keep in step.
--
-- Access: server-only. No client code reads or writes this table — the only reader is
-- app/api/landing/generate/route.ts, which runs on the server with the caller's own token. The
-- project has no service-role key (lib/config.ts ships only the publishable key), so "RLS with no
-- policy at all" would leave the route unable to read its own cache. The policy below is therefore
-- the tightest one that still works: one workspace, the caller's own, for signed-in callers only.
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

-- No policy for anon: the table is invisible to anyone not signed in.
drop policy if exists landing_brief_generations_all on landing_brief_generations;
drop policy if exists landing_brief_generations_own on landing_brief_generations;

create policy landing_brief_generations_own on landing_brief_generations
  for all
  to authenticated
  using (
    workspace_id = (
      select m.workspace_id from memberships m
      where m.user_id = auth.uid() and m.deleted_at is null
      limit 1
    )
  )
  with check (
    workspace_id = (
      select m.workspace_id from memberships m
      where m.user_id = auth.uid() and m.deleted_at is null
      limit 1
    )
  );

commit;
