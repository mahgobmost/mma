-- 0257: purchase_order_receive تكتب التكلفة في product_costs بدل store_products.cost/store_variants.cost
-- قرار صاحب المنتج: التكلفة مكانها product_costs (المحرر+ بس)، والأعمدة القديمة تتشال في ميجريشن تانية بعد التأكد.
-- منطق المخزون زي ما هو بالحرف: نفس الأقفال ونفس الترتيب ونفس stock_movements.
-- اللي اتغير بس: بدل `cost = line.unit_cost` على جدول المنتج/المتغير → upsert في product_costs.

begin;

create or replace function public.purchase_order_receive(p_po uuid)
returns purchase_orders
language plpgsql
security definer
set search_path to 'public'
as $function$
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
      update store_variants set stock = coalesce(stock, 0) + line.quantity
       where id = line.variant_id;

      insert into product_costs(workspace_id, variant_id, cost, updated_at)
      values (po.workspace_id, line.variant_id, line.unit_cost, now())
      on conflict (variant_id) where variant_id is not null
      do update set cost = excluded.cost, updated_at = now();

      insert into stock_movements(workspace_id, variant_id, product_id, delta, reason)
      values (po.workspace_id, line.variant_id, line.product_id, line.quantity, 'restock');
    else
      if line.product_id is null then
        raise exception 'purchase_line_has_no_product';
      end if;

      update store_products set stock = coalesce(stock, 0) + line.quantity
       where id = line.product_id;

      insert into product_costs(workspace_id, product_id, cost, updated_at)
      values (po.workspace_id, line.product_id, line.unit_cost, now())
      on conflict (product_id) where product_id is not null
      do update set cost = excluded.cost, updated_at = now();

      insert into stock_movements(workspace_id, product_id, delta, reason)
      values (po.workspace_id, line.product_id, line.quantity, 'restock');
    end if;
  end loop;

  update purchase_orders set status = 'received', received_at = now() where id = p_po
  returning * into po;
  return po;
end;
$function$;

revoke all on function public.purchase_order_receive(uuid) from public, anon;

grant execute on function public.purchase_order_receive(uuid) to authenticated;

commit;
