-- DESTRUCTIVE: drops landing_orders_scope_audit. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Back to the loose policy. This re-opens the cross-tenant read: use it only to get the old behaviour
-- back long enough to diagnose, never as the resting state.
drop policy if exists landing_orders_read on landing_orders;
create policy landing_orders_read on landing_orders for select to authenticated
  using (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null));

drop policy if exists landing_orders_update on landing_orders;
create policy landing_orders_update on landing_orders for update to authenticated
  using (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null))
  with check (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null));

drop table if exists landing_orders_scope_audit;
drop index if exists landing_orders_workspace_idx;
alter table landing_orders drop column if exists workspace_id;
