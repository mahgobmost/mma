-- A returned piece comes back to the shelf even when the product has no options.
--
-- `store_return_set_status` restocked only lines carrying a `variant_id`, so a shop selling a product
-- without options took the piece off stock when it sold and never got it back when it was returned: the
-- tab said «وصلت المخزن» and `stock` never moved. The order trigger learned this lesson in 0116; this is
-- the same fix on the way back.

create or replace function store_return_set_status(p_return uuid, p_status text)
returns store_returns
language plpgsql
security definer
set search_path = public
as $fn$
declare
  r store_returns;
  step integer;
  target integer;
  line record;
begin
  select * into r from store_returns where id = p_return;
  if not found then
    raise exception 'return_not_found';
  end if;
  if not is_workspace_editor(r.workspace_id) then
    raise exception 'not_allowed';
  end if;

  step := case r.status
    when 'requested' then 1 when 'approved' then 2 when 'received' then 3 when 'refunded' then 4 else 0 end;
  target := case p_status
    when 'requested' then 1 when 'approved' then 2 when 'received' then 3 when 'refunded' then 4 else 0 end;

  if target = 0 then
    raise exception 'unknown_status';
  end if;
  if target < step then
    raise exception 'status_goes_forward_only';
  end if;

  -- The shelf comes back first, then the state says so: the other order would leave a return that reads
  -- «مستلم» with the pieces missing from stock.
  if target >= 3 and step < 3 then
    -- A line with an option restocks that option.
    for line in
      select variant_id, quantity from store_return_items
       where return_id = p_return and restock and variant_id is not null
    loop
      update store_variants
         set stock = stock + line.quantity
       where id = line.variant_id and stock is not null;
      if found then
        insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
        values (r.workspace_id, line.variant_id, line.quantity, 'return', r.order_id);
      end if;
    end loop;

    -- A line without an option restocks the product itself. The ledger row carries the product, the
    -- quantity and the order it came back from, so the count can be explained later.
    for line in
      select product_id, quantity from store_return_items
       where return_id = p_return and restock and variant_id is null and product_id is not null
    loop
      update store_products
         set stock = stock + line.quantity
       where id = line.product_id and stock is not null;
      if found then
        insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
        values (r.workspace_id, line.product_id, line.quantity, 'return', r.order_id);
      end if;
    end loop;
  end if;

  update store_returns set
    status = p_status,
    approved_at = case when p_status = 'approved' and approved_at is null then now() else approved_at end,
    received_at = case when p_status = 'received' and received_at is null then now() else received_at end,
    refunded_at = case when p_status = 'refunded' and refunded_at is null then now() else refunded_at end
  where id = p_return
  returning * into r;

  return r;
end;
$fn$;
