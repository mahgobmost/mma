-- 0327 — الاسترداد من اللي اتحصّل بس
-- المشكلة: guard_refund_cap كان بياخد السقف = cod_collected، ولو فاضي بياخده = total
-- للأوردر المسلّم. يعني أوردر مسلّم ما اتحصّلش منه ولا جنيه كان ينفع يتسجل عليه استرداد
-- بالكامل، وده بيطلّع صافي إيراد سالب على الشاشة وفلوس بتطلع من غير ما تدخل.
-- الحل: السقف = cod_collected بس. مفيش استرداد لفلوس ما دخلتش.
-- وكمان sales_report بيفصل الاسترداد المغطّى عن غير المغطّى، فالصافي مبيبقاش سالب أبدًا
-- والفرق بيظهر في خانة لوحده بدل ما يتخبّى.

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

  -- 0327: السقف هو المحصّل فعلًا. الأوردر المسلّم مش معناه إن الفلوس اتقبضت.
  v_cap := coalesce(v_order.cod_collected, 0);

  select coalesce(sum(r.amount), 0) into v_others
    from public.store_returns r
   where r.order_id = new.order_id
     and r.status = 'refunded'
     and r.id is distinct from new.id;

  if coalesce(new.amount, 0) > v_cap - v_others then
    if v_cap <= 0 then
      raise exception 'refund_exceeds_cap' using errcode = '23514',
        hint = format('الأوردر ده ما اتحصّلش منه ولا جنيه (المحصّل 0، المطلوب %s). سجّل التحصيل الأول وبعدها تقدر تسترد.',
                      coalesce(new.amount, 0));
    end if;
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

  -- 0327: نفس سقف guard_refund_cap بالحرف
  v_cap := coalesce(v_order.cod_collected, 0);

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

create or replace function public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone)
returns jsonb
language plpgsql
set search_path to 'public'
as $function$
begin
  if p_from is null or p_to is null or p_from >= p_to then
    raise exception 'invalid_period';
  end if;
  return (
    with scoped as (
      select o.id, o.status, o.payment_status, o.total, o.cod_collected, o.governorate, o.created_at
      from public.landing_orders o
      where o.workspace_id = p_workspace
        and o.created_at >= p_from
        and o.created_at < p_to
        and o.archived_at is null
    ),
    live as (
      select * from scoped
       where status not in ('cancelled', 'returned', 'shipment_returned')
    ),
    -- 0327: كل أوردر لوحده — المسترد المغطّى هو اللي اتحصّل، والباقي غير مغطّى وبيتقال لوحده
    refunds as (
      select
        coalesce(sum(least(rf.paid, rf.collected)), 0)              as covered,
        coalesce(sum(greatest(rf.paid - rf.collected, 0)), 0)       as uncollected
      from (
        select s.id,
               coalesce(s.cod_collected, 0) as collected,
               coalesce(sum(r.amount) filter (where r.status = 'refunded'), 0) as paid
        from scoped s
        left join public.store_returns r on r.order_id = s.id
        group by s.id, s.cod_collected
      ) rf
    ),
    nums as (
      select
        (select coalesce(sum(total), 0) from live where total is not null) as orders_value,
        (select coalesce(sum(coalesce(cod_collected, 0)), 0) from live) as collected,
        (select covered from refunds) as refunded_covered,
        (select uncollected from refunds) as refunded_uncollected
    )
    select jsonb_build_object(
      'orders_value', (select orders_value from nums),
      'collected', (select collected from nums),
      'refunded', (select refunded_covered + refunded_uncollected from nums),
      'refundedUncollected', (select refunded_uncollected from nums),
      'net', (select greatest(collected - refunded_covered, 0) from nums),
      'revenue', (select greatest(collected - refunded_covered, 0) from nums),
      'orders', (select count(*) from scoped),
      'cancelled', (select count(*) from scoped where status = 'cancelled'),
      'returned', (select count(*) from scoped where status in ('returned', 'shipment_returned')),
      'returnedValue', (select coalesce(sum(total), 0) from scoped where status in ('returned', 'shipment_returned')),
      'withTotal', (select count(*) from live where total is not null),
      'average', (select case when count(*) = 0 then null else round(avg(total), 2) end from live where total is not null),
      'byDay', coalesce((
        select jsonb_agg(jsonb_build_object('day', day, 'orders', orders, 'revenue', revenue) order by day)
        from (select (created_at at time zone 'Africa/Cairo')::date as day, count(*) as orders,
                     coalesce(sum(total), 0) as revenue
              from live group by 1) d), '[]'::jsonb),
      'byGovernorate', coalesce((
        select jsonb_agg(jsonb_build_object('governorate', governorate, 'orders', orders, 'revenue', revenue)
                         order by revenue desc, governorate)
        from (select coalesce(nullif(trim(governorate), ''), 'مش مسجّل') as governorate,
                     count(*) as orders, coalesce(sum(total), 0) as revenue
              from live group by 1) g), '[]'::jsonb),
      'byStatus', coalesce((
        select jsonb_agg(jsonb_build_object('status', status, 'orders', orders) order by orders desc)
        from (select status, count(*) as orders from scoped group by 1) s), '[]'::jsonb)
    )
  );
end
$function$;
