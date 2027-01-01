-- 0324 — التقرير يقول اللي بيقيسه: قيمة أوردرات · فلوس دخلت · مرتجع · صافي.
--
-- المشكلة المقيسة على مساحة `12fbf74b`:
--   * `sales_report` كان بيجمع `sum(total)` لكل أوردر `status <> 'cancelled'` ويسميه «revenue».
--     الـ11 أوردر غير المؤرشفين كلهم `payment_status = 'unpaid'` = 7,078 — يعني «إيراد» بلا فلوس.
--   * أوردر مرتجع ومدفوع (#51، 414) كان بيدخل الإيراد، ومفيش خصم لأن مفيش صف `store_returns`.
--     القياس: 7,078 → 7,492 لما اتشال الأرشفة.
--   * `v_store_uncollected` كان بيطالب بـ1,325 على 3 أوردرات بضاعتها رجعت (مرتجع `received`).
--
-- الأربع خانات بقت مسماة، وكل واحدة بتتحسب من حقل مش من الاسم:
--   orders_value = sum(total)                      — قيمة الأوردرات (بدون ملغي/مرتجع)
--   collected    = sum(coalesce(cod_collected,0))   — الفلوس اللي دخلت
--   refunded     = sum(store_returns.amount)        — اللي رجع للعميل (refunded بس)
--   net          = collected - refunded             — الصافي
--   revenue      = net  (اسم متوافق للشاشات القديمة — رقم حقيقي مش متضخم)

begin;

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
    -- 0324: المرتجع مش إيراد
    live as (
      select * from scoped
       where status not in ('cancelled', 'returned', 'shipment_returned')
    ),
    refunds as (
      select coalesce(sum(r.amount), 0) as amt
      from public.store_returns r
      join scoped s on s.id = r.order_id
      where r.status = 'refunded'
    ),
    nums as (
      select
        (select coalesce(sum(total), 0) from live where total is not null) as orders_value,
        (select coalesce(sum(coalesce(cod_collected, 0)), 0) from live) as collected,
        (select amt from refunds) as refunded
    )
    select jsonb_build_object(
      'orders_value', (select orders_value from nums),
      'collected', (select collected from nums),
      'refunded', (select refunded from nums),
      'net', (select collected - refunded from nums),
      'revenue', (select collected - refunded from nums),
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
end;
$function$;

-- الفيو: أوردر ليه مرتجع مستلَم (البضاعة رجعت) مش دَين.
-- اخترت الاستثناء مش الخصم: المرتجع المستلَم مبلغه `null` (4 صفوف على الحي)، فالخصم بيدّي صفر
-- والمطالبة تفضل. والبضاعة لما ترجع، المطالبة بتنتهي في العين مش في الفلوس.
create or replace view public.v_store_uncollected
with (security_invoker = true) as
select
  o.workspace_id,
  o.id                                                    as order_id,
  o.order_no,
  o.name                                                  as customer_name,
  o.phone,
  o.governorate,
  o.total,
  coalesce(o.cod_collected, 0)                            as collected,
  coalesce(r.refunded, 0)                                 as refunded,
  greatest(o.total - coalesce(o.cod_collected, 0)
                   - coalesce(r.refunded, 0), 0)          as owed,
  o.delivered_at,
  (current_date - o.delivered_at::date)                   as days_since_delivery
from public.landing_orders o
left join (
  select order_id, sum(amount) filter (where status = 'refunded') as refunded
    from public.store_returns
   group by order_id
) r on r.order_id = o.id
where o.status = 'delivered'
  and o.payment_status <> 'paid'
  and o.delivered_at is not null
  -- 0324: البضاعة رجعت → مفيش دَين
  and not exists (
    select 1 from public.store_returns r2
     where r2.order_id = o.id and r2.status = 'received'
  )
  and greatest(o.total - coalesce(o.cod_collected, 0)
                       - coalesce(r.refunded, 0), 0) > 0;

comment on view public.v_store_uncollected is
  'أوردرات متسلّمة لسه فيها فلوس مستحقة (المحصّل + المرتجع أقل من الإجمالي)، مع عدد الأيام من التسليم. الأوردر اللي بضاعته رجعت (مرتجع مستلَم) مش داخل.';

revoke all on public.v_store_uncollected from anon;
grant select on public.v_store_uncollected to authenticated;

commit;
