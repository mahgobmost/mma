-- 0241 — a read-only member stops seeing the shop's internals.
--
-- The audit showed a viewer (member, not editor) reading: the abandoned-cart table including each cart's
-- bearer `token` — which is the credential `cart_update` accepts from `anon`, so a viewer could write into a
-- customer's cart — plus purchase orders and their unit costs, and customer segments.
--
-- These four tables move their SELECT policy from `is_workspace_member` to `is_workspace_editor`. Writes were
-- already editor-only; only reading narrows. Owners and editors are unaffected.
--
-- Not touched here: `store_products.cost` / `store_variants.cost` (the builder moves those to `product_costs`),
-- and `organization_usage`, which is already gated by `has_permission(org, 'org.manage')` — owner only.
--
-- Rollback: /downloads/0241_viewer_loses_internal_tables_rollback.sql

begin;

-- 1) store_carts — read: editor and above
drop policy if exists store_carts_member_read on public.store_carts;
create policy store_carts_editor_read on public.store_carts
  for select to authenticated
  using (public.is_workspace_editor(workspace_id));

-- 2) purchase_orders — the ALL/member policy becomes read(editor) + write(editor)
drop policy if exists purchase_orders_member on public.purchase_orders;
create policy purchase_orders_editor_read on public.purchase_orders
  for select to authenticated
  using (public.is_workspace_editor(workspace_id));
create policy purchase_orders_editor_write on public.purchase_orders
  for all to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

-- 3) purchase_order_items — follows its order
drop policy if exists purchase_order_items_member on public.purchase_order_items;
create policy purchase_order_items_editor_read on public.purchase_order_items
  for select to authenticated
  using (exists (select 1 from public.purchase_orders po
                  where po.id = purchase_order_items.purchase_order_id
                    and public.is_workspace_editor(po.workspace_id)));
create policy purchase_order_items_editor_write on public.purchase_order_items
  for all to authenticated
  using (exists (select 1 from public.purchase_orders po
                  where po.id = purchase_order_items.purchase_order_id
                    and public.is_workspace_editor(po.workspace_id)))
  with check (exists (select 1 from public.purchase_orders po
                  where po.id = purchase_order_items.purchase_order_id
                    and public.is_workspace_editor(po.workspace_id)));

-- 4) customer_segments — read: editor and above
drop policy if exists customer_segments_read on public.customer_segments;
create policy customer_segments_editor_read on public.customer_segments
  for select to authenticated
  using (public.is_workspace_editor(workspace_id));

notify pgrst, 'reload schema';

commit;
