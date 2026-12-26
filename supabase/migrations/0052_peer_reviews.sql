-- Where a reviewer and a writer disagreed, kept as a row.
--
-- The spec's peer-review section says disagreements are recorded. A disagreement is not a different
-- number: it is a reviewer more than a margin away from the writer's own score, or a critic that names
-- a conflict in words. Both are rows here, with the reason, so "they disagreed" is answerable later.
--
-- Written only when PEER_REVIEW=on: the chain behaves exactly as before until that setting is set.
begin;

create table if not exists peer_reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  run_id uuid references runs(id) on delete cascade,
  reviewer_agent text not null,
  reviewed_agent text not null,
  kind text not null check (kind in ('score', 'conflict')),
  reviewer_score numeric,
  writer_score numeric,
  detail text not null,
  created_at timestamptz not null default now()
);

create index if not exists peer_reviews_run_idx on peer_reviews (run_id, created_at desc);

alter table peer_reviews enable row level security;
grant select, insert on peer_reviews to authenticated;

drop policy if exists peer_reviews_read on peer_reviews;
create policy peer_reviews_read on peer_reviews for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists peer_reviews_write on peer_reviews;
create policy peer_reviews_write on peer_reviews for insert to authenticated
  with check (is_workspace_member(workspace_id));

commit;
