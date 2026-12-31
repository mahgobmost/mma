-- Rollback of 0159: the ledger row for a product line goes back to naming only the variant (null).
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

grant execute on function public.purchase_order_receive(uuid) to authenticated;
