-- rollback 0330 — نرجّع التعريفات القديمة اللي كانت في الريبو قبل 0330.
-- المصدر: نسخة الريبو نفسها (ملف كل دالة مذكور فوق تعريفها).
-- مفيش begin;/commit; · مفيش drop/delete/update.

-- من: 0157_membership_update.sql
create or replace function public.guard_membership_update()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $fn$
begin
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
$fn$;

-- من: 0154_order_items_and_stock.sql
create or replace function public.order_item_stock_apply()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from public.landing_orders o where o.id = new.order_id and o.product_id is not null) then
    return new;
  end if;
  perform public.stock_take(new.workspace_id, new.product_id, new.variant_id, new.qty, new.order_id);
  return new;
end;
$$;

-- من: 0164_functions_from_live.sql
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
       and coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(item.variant_id, '00000000-0000-0000-0000-000000000000'::uuid)
       and coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(item.product_id, '00000000-0000-0000-0000-000000000000'::uuid);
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
$function$;

-- من: 0164_functions_from_live.sql
CREATE OR REPLACE FUNCTION public.order_stock_reverse()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_taken integer;
begin
  perform set_config('app.stock_ledger', 'on', true);
  if new.status not in ('cancelled', 'returned') then return new; end if;
  if old.status in ('cancelled', 'returned') then return new; end if;

  select coalesce(sum(delta), 0) into v_taken
    from public.stock_movements
   where ref_order_id = new.id and reason in ('sale', 'oversold');
  if v_taken >= 0 then return new; end if;

  if new.variant_id is not null then
    update public.store_variants set stock = coalesce(stock, 0) - v_taken where id = new.variant_id;
    insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
    values (new.workspace_id, new.variant_id, -v_taken, new.status, new.id);
  elsif new.product_id is not null then
    update public.store_products set stock = coalesce(stock, 0) - v_taken where id = new.product_id;
    insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
    values (new.workspace_id, new.product_id, -v_taken, new.status, new.id);
  end if;
  return new;
end;
$function$;

-- من: 0116_product_stock.sql
create or replace function public.product_belongs(p_product uuid, p_ws uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.store_products p where p.id = p_product and p.workspace_id = p_ws);
$$;

-- من: 0184_store_settings_atomic.sql
create or replace function public.save_store_options(p_page uuid, p_options jsonb)
returns jsonb
language sql
security invoker
set search_path to 'public'
as $$
  update public.landing_pages
     set body = jsonb_set(
                  coalesce(body, '{}'::jsonb),
                  '{options}',
                  coalesce(body -> 'options', '{}'::jsonb) || coalesce(p_options, '{}'::jsonb),
                  true
                )
   where id = p_page
  returning body -> 'options';
$$;
