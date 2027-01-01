-- rollback 0327 — نرجّع السقف القديم (cod_collected أو total لو مسلّم) والـsales_report القديم.
create or replace function public.guard_refund_cap()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_order  landing_orders;
  v_cap    numeric;
  v_others numeric;
begin
  if new.status <> 'refunded' then return new; end if;

  select * into v_order from public.landing_orders where id = new.order_id;
  if not found then return new; end if;

  v_cap := coalesce(
    v_order.cod_collected,
    case when v_order.status = 'delivered' then v_order.total else 0 end,
    0
  );

  select coalesce(sum(r.amount), 0) into v_others
    from public.store_returns r
   where r.order_id = new.order_id
     and r.status = 'refunded'
     and r.id is distinct from new.id;

  if coalesce(new.amount, 0) > v_cap - v_others then
    raise exception 'refund_exceeds_cap' using errcode = '23514',
      hint = format('المتاح للرد على الأوردر ده %s والمطلوب %s (المحصّل %s، مردود قبله %s).',
                    greatest(0, v_cap - v_others), coalesce(new.amount, 0), v_cap, v_others);
  end if;

  return new;
end
$function$;

create or replace function public.sync_order_refund_state()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_cap      numeric;
  v_refunded numeric;
  v_order    landing_orders;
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
    update public.landing_orders
       set payment_status = 'paid',
           paid_at = coalesce(paid_at, now())
     where id = new.order_id;
  end if;

  return null;
end
$function$;
