-- rollback of 0241: read policies back to is_workspace_member
begin;
drop policy if exists store_carts_editor_read on public.store_carts;
create policy store_carts_member_read on public.store_carts for select to authenticated using (public.is_workspace_member(workspace_id));

drop policy if exists purchase_orders_editor_read on public.purchase_orders;
drop policy if exists purchase_orders_editor_write on public.purchase_orders;
create policy purchase_orders_member on public.purchase_orders for all to authenticated using (public.is_workspace_member(workspace_id));

drop policy if exists purchase_order_items_editor_read on public.purchase_order_items;
drop policy if exists purchase_order_items_editor_write on public.purchase_order_items;
create policy purchase_order_items_member on public.purchase_order_items for all to authenticated
  using (exists (select 1 from public.purchase_orders po where po.id = purchase_order_items.purchase_order_id and public.is_workspace_member(po.workspace_id)));

drop policy if exists customer_segments_editor_read on public.customer_segments;
create policy customer_segments_read on public.customer_segments for select to authenticated using (public.is_workspace_member(workspace_id));
commit;
