-- rollback 0307 — رجوع جسم الدالة لنسخة 0304، والقيد يرجع NOT VALID زي 0295
begin;

create or replace function public.landing_orders_total_matches_lines()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_sum numeric;
  v_n   integer;
  v_exp numeric;
begin
  if new.total is null or new.unit_price is not null then
    return new;
  end if;

  select coalesce(sum(i.unit_price * i.qty), 0), count(*)
    into v_sum, v_n
    from public.landing_order_items i
   where i.order_id = new.id;

  if v_n = 0 then
    return new;
  end if;

  v_exp := v_sum + coalesce(new.shipping, 0) + coalesce(new.fee, 0) - coalesce(new.discount, 0);
  if new.total <> v_exp then
    raise exception 'order_total_not_components: الإجمالي % مش مساوي السطور % + شحن % + رسوم % − خصم % = %',
      new.total, v_sum, coalesce(new.shipping,0), coalesce(new.fee,0), coalesce(new.discount,0), v_exp
      using errcode = '23514';
  end if;
  return new;
end
$function$;

alter table public.landing_orders drop constraint if exists landing_orders_total_matches_components;
alter table public.landing_orders
  add constraint landing_orders_total_matches_components
  check (
    total is null
    or unit_price is null
    or total = unit_price*coalesce(quantity,1)+coalesce(shipping,0)+coalesce(fee,0)-coalesce(discount,0)
  ) not valid;

commit;
