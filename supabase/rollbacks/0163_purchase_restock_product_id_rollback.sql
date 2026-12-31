-- 0163_por_merged_rollback.sql
-- رولباك 0163: يرجّع purchase_order_receive للنسخة اللي كانت شغّالة قبله بالحرف —
-- نسخة 0159 (حراساتنا الأربعة + product_id في فرع المنتج)، من غير تعديل فرع الفارينت اللي جه في 0163.
-- مصدر الجسم: 0159_purchase_restock_product_id.sql (منسوخ من pg_get_functiondef وقت تنفيذه).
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
commit;
