-- rollback 0306: يرجّع جسم `sync_order_refund_state` زي ما كان قبل 0306 (بدون تسجيل paid_at).
begin;

create or replace function public.sync_order_refund_state()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $function$
declare
  v_cap numeric;
  v_refunded numeric;
  v_order landing_orders;
begin
  select * into v_order from public.landing_orders where id = new.order_id for update;
  if not found then return null; end if;

  v_cap := coalesce(v_order.cod_collected, case when v_order.status = 'delivered' then v_order.total else 0 end, 0);

  select coalesce(sum(amount), 0) into v_refunded
    from public.store_returns
   where order_id = new.order_id and status = 'refunded';

  if v_cap > 0 and v_refunded = v_cap and v_order.payment_status is distinct from 'refunded' then
    update public.landing_orders set payment_status = 'refunded' where id = new.order_id;
  elsif v_cap > 0 and v_refunded < v_cap and v_order.payment_status = 'refunded' then
    update public.landing_orders set payment_status = 'paid' where id = new.order_id;
  end if;

  return null;
end
$function$;

commit;
