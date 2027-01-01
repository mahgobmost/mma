-- 0236 — a product's cost price stops being readable by every workspace member.
--
-- Proven live before writing this: a viewer of workspace 64b98e7c read `cost` = 100.00 on two products,
-- because `store_products_read` / `store_variants_read` only ask `is_workspace_member`. Cost is margin data.
--
-- This migration only adds: a table, its policies, and a copy of the two existing values. It drops nothing
-- and changes no existing column, so the app keeps working exactly as it does now.
-- The cost columns are dropped later (0237), only after the code reads this table.
--
-- Rollback: /downloads/0236_product_costs_rollback.sql

begin;

create table if not exists public.product_costs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  product_id uuid references public.store_products(id) on delete cascade,
  variant_id uuid references public.store_variants(id) on delete cascade,
  cost numeric(12,2),
  updated_at timestamptz not null default now(),
  constraint product_costs_one_target check (num_nonnulls(product_id, variant_id) = 1),
  constraint product_costs_cost_nonneg check (cost is null or cost >= 0)
);

create unique index if not exists product_costs_product_uidx
  on public.product_costs (product_id) where product_id is not null;
create unique index if not exists product_costs_variant_uidx
  on public.product_costs (variant_id) where variant_id is not null;
create index if not exists product_costs_workspace_idx
  on public.product_costs (workspace_id);

alter table public.product_costs enable row level security;

drop policy if exists product_costs_editor_all on public.product_costs;
create policy product_costs_editor_all on public.product_costs
  for all to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

revoke all on public.product_costs from anon;
revoke all on public.product_costs from public;
grant select, insert, update, delete on public.product_costs to authenticated;
grant all on public.product_costs to service_role;

-- the two values that exist today
insert into public.product_costs (workspace_id, product_id, cost)
select p.workspace_id, p.id, p.cost
  from public.store_products p
 where p.cost is not null
on conflict do nothing;

insert into public.product_costs (workspace_id, variant_id, cost)
select v.workspace_id, v.id, v.cost
  from public.store_variants v
 where v.cost is not null
on conflict do nothing;

commit;
