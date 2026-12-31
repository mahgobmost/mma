-- 0163 — purchase_order_receive: product_id on the restock movement of a product with no options.
--
-- This body is the live function as `pg_get_functiondef` returned it, not a copy written by hand: the
-- previous attempt (0159, withdrawn) was built on the repo's 0112 copy and would have dropped four
-- guards — `app.stock_ledger`, the `for update` on the purchase order, the deadlock-free
-- `order by coalesce(variant_id, product_id)`, and `purchase_line_has_no_product`. Do not retype it.
-- The only difference from the live version is `product_id` in the variant branch's ledger row.
begin;
CREATE OR REPLACE FUNCTION public.purchase_order_receive(p_po uuid)
 RETURNS purchase_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  po purchase_orders;
  line record;
begin
  perform set_config('app.stock_ledger', 'on', true);
  select * into po from purchase_orders where id = p_po for update;
  if not found then raise exception 'purchase_order_not_found'; end if;
  if not is_workspace_editor(po.workspace_id) then raise exception 'not_allowed'; end if;
  if po.status = 'received' then raise exception 'already_received'; end if;
  if po.status = 'cancelled' then raise exception 'cancelled'; end if;

  -- ترتيب ثابت للأقفال: نفس ترتيب أي نداء تاني على نفس المنتجات
  for line in
    select * from purchase_order_items where purchase_order_id = p_po
     order by coalesce(variant_id, product_id)
  loop
    if line.variant_id is not null then
      update store_variants set stock = coalesce(stock, 0) + line.quantity, cost = line.unit_cost
       where id = line.variant_id;
      insert into stock_movements(workspace_id, variant_id, product_id, delta, reason)
      values (po.workspace_id, line.variant_id, line.product_id, line.quantity, 'restock');
    else
      if line.product_id is null then
        raise exception 'purchase_line_has_no_product';
      end if;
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
$function$;
comment on function public.purchase_order_receive(uuid) is 'استلام أمر شراء: بيزوّد ستوك المنتج/الفارينت ويكتب حركة restock مربوطة بالمنتج والفارينت. بيقفل صف الأمر (for update) وبيلف على السطور بترتيب ثابت، وبيفتح app.stock_ledger قبل أي تحديث ستوك. 0163: product_id بقى بيتكتب في فرع الفارينت كمان.';
commit;
