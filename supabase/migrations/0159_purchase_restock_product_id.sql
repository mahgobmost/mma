-- A purchase order that restocks a product with no options wrote a movement with no product on it.
--
-- `purchase_order_receive` had two branches: a line with a variant moved the variant's stock and wrote
-- the variant on the ledger row; a line without one moved the product's stock and then wrote
-- `variant_id = null` and nothing else. Since 0116 the ledger has a `product_id`, so those rows carried
-- neither column and a per-product history could not explain where the pieces came from. Two received
-- orders were confirmed doing this. The product branch now names the product.
--
-- Nothing else changes: the same guards, the same order of writes, the same return value.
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
      insert into stock_movements(workspace_id, variant_id, product_id, delta, reason)
      values (po.workspace_id, line.variant_id, line.product_id, line.quantity, 'restock');
    else
      update store_products set stock = coalesce(stock, 0) + line.quantity, cost = line.unit_cost
       where id = line.product_id;
      insert into stock_movements(workspace_id, product_id, delta, reason)
      values (po.workspace_id, line.product_id, line.quantity, 'restock');
    end if;
  end loop;

  update purchase_orders set status = 'received', received_at = now() where id = p_po
  returning * into po;
  return po;
end;
$$;

grant execute on function public.purchase_order_receive(uuid) to authenticated;
