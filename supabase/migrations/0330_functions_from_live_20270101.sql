-- Captures the live definitions of 6 functions where the repo copy was older than live (2027-01-01). Live is the source of truth. This is not a reconstruction of history; it makes the repo match the database.

-- 0330 — الدوال الستة اللي نسخة الريبو منها كانت أقدم من الحي.
-- الستة: guard_membership_update · order_item_stock_apply · order_items_stock_reverse
--        order_stock_reverse · product_belongs · save_store_options
-- كل تعريف تحت منسوخ من pg_get_functiondef على اللايف يوم 2027-01-01، بالحرف.
-- مفيش begin;/commit; جوه الملف · مفيش drop/delete/update.
-- مش إعادة بناء تاريخ: ده بيخلّي الريبو يطابق القاعدة، زي 0164_functions_from_live.sql.

CREATE OR REPLACE FUNCTION public.guard_membership_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- مساحة مقفولة: مفيش «آخر مالك» تتحميه. مسار إقفال الحساب بيقفل المساحة الأول وبعدين بيشيل العضويات.
  if exists (select 1 from public.workspaces w where w.id = old.workspace_id and w.deleted_at is not null) then
    return new;
  end if;

  if new.workspace_id <> old.workspace_id or new.user_id <> old.user_id then
    raise exception 'membership_identity_is_immutable';
  end if;

  if old.role = 'owner'
     and (new.role <> 'owner' or new.deleted_at is not null)
     and (select count(*) from public.memberships
           where workspace_id = old.workspace_id and role = 'owner' and deleted_at is null) <= 1 then
    raise exception 'last_owner_cannot_be_removed';
  end if;

  return new;
end
$function$
;
CREATE OR REPLACE FUNCTION public.order_item_stock_apply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if current_setting('app.skip_item_stock', true) = 'on' then
    return new;
  end if;

  if exists (select 1 from public.landing_orders o where o.id = new.order_id and o.product_id is not null) then
    return new;
  end if;
  perform public.stock_take(new.workspace_id, new.product_id, new.variant_id, new.qty, new.order_id);
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.order_items_stock_reverse()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare item record; v_taken integer;
begin
  -- تحديث الستوك جوه الدالة دي لازم يفتح علم الدفتر، وإلا تريجر الدفتر بيكتب حركة
  -- `adjustment` زيادة مع كل إرجاع — نفس الدرس اللي في stock_take.
  perform set_config('app.stock_ledger', 'on', true);
  if new.status not in ('cancelled', 'returned') then return new; end if;
  if old.status in ('cancelled', 'returned') then return new; end if;
  -- The order row's own reversal owns an order that names a product; the lines own the rest. Same rule
  -- as the take, so cancelling cannot put the count back twice.
  if new.product_id is not null then return new; end if;

  for item in select * from public.landing_order_items where order_id = new.id loop
    select coalesce(sum(delta), 0) into v_taken
      from public.stock_movements
     where ref_order_id = new.id
       and reason in ('sale', 'oversold')
       -- 0202: المطابقة كانت بالـvariant_id وproduct_id مع بعض، وأي سطر بييجي بخيار بياخد
       -- حركة مسجّلة بالـvariant_id بس (product_id فيها null) — فالمرتجع ماكانش بيلاقيها
       -- والمخزون يفضل مخصوم للأبد. المطابقة بقت: الخيار لو موجود، وإلا المنتج.
       and case when item.variant_id is not null then variant_id = item.variant_id
                else product_id is not distinct from item.product_id end;
    if v_taken >= 0 then continue; end if;

    if item.variant_id is not null then
      update public.store_variants set stock = coalesce(stock, 0) - v_taken where id = item.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (new.workspace_id, item.variant_id, -v_taken, new.status, new.id);
    elsif item.product_id is not null then
      update public.store_products set stock = coalesce(stock, 0) - v_taken where id = item.product_id;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (new.workspace_id, item.product_id, -v_taken, new.status, new.id);
    end if;
  end loop;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.order_stock_reverse()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_net integer;
  v_qty integer := coalesce(new.quantity, 1);
  v_stock integer;
  v_take integer;
  v_after integer;
begin
  perform set_config('app.stock_ledger', 'on', true);
  -- الحالة اللي معناها «البضاعة بره المحل» ولا لأ.
  if (new.status in ('cancelled','returned','shipment_returned')) = (old.status in ('cancelled','returned','shipment_returned')) then
    return new;
  end if;

  -- صافي اللي اتخصم على الأوردر ده من حركاته هو نفسه (مش من كل الأوردرات).
  select coalesce(sum(delta), 0) into v_net
    from public.stock_movements
   where ref_order_id = new.id and reason in ('sale','oversold','cancelled','returned','shipment_returned');

  if new.status in ('cancelled','returned','shipment_returned') then
    -- رجوع البضاعة: لو مفيش حاجة مخصومة أصلًا، مفيش حاجة ترجع. ده اللي بيمنع التضخّم.
    if v_net >= 0 then return new; end if;
    if new.variant_id is not null then
      update public.store_variants set stock = coalesce(stock, 0) - v_net where id = new.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.variant_id, -v_net, new.status, new.id);
    elsif new.product_id is not null then
      update public.store_products set stock = coalesce(stock, 0) - v_net where id = new.product_id;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.product_id, -v_net, new.status, new.id);
    end if;
    return new;
  end if;

  -- رجوع للشحن بعد «مرتجع من الشحن»: البضاعة خرجت تاني، فلازم تتخصم تاني — وإلا المخزون بيفضل مرجّع
  -- وهي بره المحل. نفس منطق الخصم عند الإنشاء: ماينزلش تحت الصفر، والزيادة تتسجل oversold.
  if v_net < 0 then return new; end if;
  if new.variant_id is not null then
    select stock into v_stock from public.store_variants where id = new.variant_id and workspace_id = new.workspace_id for update;
    if not found or v_stock is null then return new; end if;
    v_take := least(v_stock, v_qty);
    update public.store_variants set stock = v_stock - v_take where id = new.variant_id;
    insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
    values (new.workspace_id, new.variant_id, -v_take, case when v_take < v_qty then 'oversold' else 'sale' end, new.id);
  elsif new.product_id is not null then
    select stock into v_stock from public.store_products where id = new.product_id and workspace_id = new.workspace_id for update;
    if not found or v_stock is null then return new; end if;
    v_take := least(v_stock, v_qty);
    update public.store_products set stock = v_stock - v_take where id = new.product_id;
    insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
    values (new.workspace_id, new.product_id, -v_take, case when v_take < v_qty then 'oversold' else 'sale' end, new.id);
  end if;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.product_belongs(p_product uuid, p_ws uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.store_products p
     where p.id = p_product
       and p.workspace_id = p_ws
       and p.deleted_at is null
  );
$function$
;
CREATE OR REPLACE FUNCTION public.save_store_options(p_page uuid, p_options jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO 'public'
AS $function$
  update public.landing_pages
     set body = jsonb_set(
                  coalesce(body, '{}'::jsonb),
                  '{options}',
                  coalesce(body -> 'options', '{}'::jsonb) || coalesce(p_options, '{}'::jsonb),
                  true
                )
   where id = p_page
     and public.is_workspace_owner(workspace_id)
  returning body -> 'options';
$function$
;
