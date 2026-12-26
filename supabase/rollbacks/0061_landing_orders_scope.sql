-- Back to the loose policy. This re-opens the cross-tenant read: use it only to get the old behaviour
-- back long enough to diagnose, never as the resting state.
begin;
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
commit;
