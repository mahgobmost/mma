-- 0036_landing_pages — the landing page a campaign points at, stored with its checks.
--
-- Additive only: one table, its index and its RLS. Nothing existing is altered and no row is
-- touched. The owner's rule is that the landing must agree with the campaign, so the row keeps
-- the campaign promise it was built from, whether the promise matched, and the violations and
-- open conflicts found at build time.
begin;

create table if not exists landing_pages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  campaign_promise text not null,
  headline text not null,
  subheadline text,
  body jsonb not null default '{}'::jsonb,
  promise_match boolean not null default false,
  violations jsonb not null default '[]'::jsonb,
  conflicts jsonb not null default '[]'::jsonb,
  model text,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists landing_pages_project_idx on landing_pages (project_id, created_at desc);

alter table landing_pages enable row level security;
drop policy if exists landing_pages_all on landing_pages;
create policy landing_pages_all on landing_pages for all using (true) with check (true);

commit;
