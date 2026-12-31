-- A custom domain is a fact about a shop, not a setting inside a page body.
--
-- The rail has carried «Domains» since the first version and the row behind it never existed: the item
-- opened `/settings`, which says nothing about a domain. This is the row. A domain is unverified until
-- the shop proves it points here — the token is what proves it, and the status is what the screen reads.
begin;

create table if not exists store_domains (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  store_id uuid not null references landing_pages(id) on delete cascade,
  domain text not null,
  -- The CNAME target the merchant is told to point at. Stored, not hardcoded, so the day the worker's
  -- hostname changes the screen follows it without a deploy.
  target text not null,
  verify_token text not null,
  status text not null default 'pending' check (status in ('pending', 'verified', 'failed')),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (domain)
);

create index if not exists store_domains_ws_idx on store_domains (workspace_id);
create index if not exists store_domains_store_idx on store_domains (store_id);

alter table store_domains enable row level security;

drop policy if exists store_domains_member on store_domains;
create policy store_domains_member on store_domains for all to authenticated
  using (is_workspace_member(workspace_id)) with check (is_workspace_member(workspace_id));

grant select, insert, update, delete on store_domains to authenticated;

commit;
