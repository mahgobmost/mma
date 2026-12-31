begin;
drop policy if exists purchase_orders_member on public.purchase_orders;
create policy purchase_orders_member on public.purchase_orders
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists purchase_order_items_member on public.purchase_order_items;
create policy purchase_order_items_member on public.purchase_order_items
  for all to authenticated
  using (exists (select 1 from public.purchase_orders po
                  where po.id = purchase_order_items.purchase_order_id
                    and public.is_workspace_member(po.workspace_id)))
  with check (exists (select 1 from public.purchase_orders po
                       where po.id = purchase_order_items.purchase_order_id
                         and public.is_workspace_editor(po.workspace_id)));

create or replace function public.purchase_order_receive(p_po uuid)
returns purchase_orders
language plpgsql security definer set search_path = public
as $$
declare
  po purchase_orders;
  line record;
begin
  select * into po from purchase_orders where id = p_po;
  if not found then raise exception 'purchase_order_not_found'; end if;
  if not is_workspace_editor(po.workspace_id) then raise exception 'not_allowed'; end if;
  if po.status = 'received' then raise exception 'already_received'; end if;
  if po.status = 'cancelled' then raise exception 'cancelled'; end if;

  for line in select * from purchase_order_items where purchase_order_id = p_po loop
    if line.variant_id is not null then
      update store_variants set stock = coalesce(stock, 0) + line.quantity, cost = line.unit_cost
       where id = line.variant_id;
      insert into stock_movements(workspace_id, variant_id, delta, reason)
      values (po.workspace_id, line.variant_id, line.quantity, 'restock');
    else
      update store_products set stock = coalesce(stock, 0) + line.quantity, cost = line.unit_cost
       where id = line.product_id;
      insert into stock_movements(workspace_id, variant_id, delta, reason)
      values (po.workspace_id, null, line.quantity, 'restock');
    end if;
  end loop;

  update purchase_orders set status = 'received', received_at = now() where id = p_po
  returning * into po;
  return po;
end;
$$;

-- مدونة عامة: الأعمدة المسموحة بس، والفلتر جوه الـview
create or replace view public.store_posts_public as
  select id, title, slug, excerpt, body, cover_url, published_at, updated_at
  from public.store_posts
  where status = 'published';
revoke all on public.store_posts_public from anon, authenticated;
grant select on public.store_posts_public to anon, authenticated;
revoke select on public.store_posts from anon;

commit;
