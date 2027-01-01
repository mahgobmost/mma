-- rollback 0301: يرجّع سياسة القراية لشكلها الحيّ القديم (أي عضو) ويرجّع grants الـanon.
begin;

drop policy if exists landing_orders_read on public.landing_orders;
create policy landing_orders_read on public.landing_orders
  for select to authenticated
  using (
    workspace_id is not null
    and exists (
      select 1 from public.memberships m
       where m.workspace_id = landing_orders.workspace_id
         and m.user_id = auth.uid()
         and m.deleted_at is null
    )
  );

grant select, insert on public.landing_orders to anon;

commit;
