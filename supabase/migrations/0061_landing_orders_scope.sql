-- Closing a cross-tenant read: an order now belongs to a workspace, and only that workspace reads it.
--
-- What was wrong: the read policy from 0042 accepted any signed-in person holding a live membership in
-- *any* organization, so a member of one tenant could read another tenant's orders. The order table had
-- no workspace of its own, which is why the policy had to reach for the loosest predicate available.
--
-- What this does, in order:
--   1. adds the missing column, and the index the scoped policies need;
--   2. fills it from the landing page the order came from — the only attribution that is exact;
--   3. leaves every row it cannot attribute *unscoped*, which the new policies make invisible. No row
--      is deleted, and nothing is guessed: the order table has no `created_by`, so a legacy row with no
--      landing page has no defensible owner;
--   4. records the counts in `landing_orders_scope_audit` and raises them as a notice, so the numbers
--      are read from the run instead of being estimated;
--   5. replaces both the read and the update policy with the scoped version. Update matters as much as
--      read: an unscoped update policy is the same leak with a write on the end.
--
-- New orders get their workspace from the order route (`app/api/landing/order/route.ts`), which reads
-- the page's own workspace before inserting.
begin;

alter table landing_orders add column if not exists workspace_id uuid references workspaces(id) on delete cascade;
create index if not exists landing_orders_workspace_idx on landing_orders (workspace_id, created_at desc);

-- The run's own numbers. RLS is on with no policy: readable by the service role (the SQL editor and
-- the engineer running this), by nobody through the API.
create table if not exists landing_orders_scope_audit (
  id uuid primary key default gen_random_uuid(),
  ran_at timestamptz not null default now(),
  total bigint not null,
  from_page bigint not null,
  unscoped bigint not null
);
alter table landing_orders_scope_audit enable row level security;

do $$
declare
  v_total bigint;
  v_from_page bigint;
  v_unscoped bigint;
begin
  select count(*) into v_total from landing_orders;

  update landing_orders o
  set workspace_id = p.workspace_id
  from landing_pages p
  where o.landing_id = p.id
    and o.workspace_id is null;
  get diagnostics v_from_page = row_count;

  select count(*) into v_unscoped from landing_orders where workspace_id is null;

  insert into landing_orders_scope_audit (total, from_page, unscoped)
  values (v_total, v_from_page, v_unscoped);

  raise notice 'landing_orders scope: total=% attributed_from_page=% unscoped=%', v_total, v_from_page, v_unscoped;
end $$;

drop policy if exists landing_orders_read on landing_orders;
create policy landing_orders_read on landing_orders for select to authenticated
  using (
    workspace_id is not null
    and exists (
      select 1 from memberships m
      where m.workspace_id = landing_orders.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists landing_orders_update on landing_orders;
create policy landing_orders_update on landing_orders for update to authenticated
  using (
    workspace_id is not null
    and exists (
      select 1 from memberships m
      where m.workspace_id = landing_orders.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  )
  with check (
    workspace_id is not null
    and exists (
      select 1 from memberships m
      where m.workspace_id = landing_orders.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

commit;
