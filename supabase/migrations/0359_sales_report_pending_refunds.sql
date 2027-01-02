-- 0359_sales_report_pending_refunds.sql
-- مبني على نص الدالة الحية (0358) حرف بحرف — حارس 0342 وحقول 0344 كلها موجودة — والتعديلات دي بس:
--   1) refunded_paid من payment_status='refunded' (مفيش شرط state) وبيتخصم من netCollected
--   2) pendingRefunds {count, amount, unmeasured, withoutRow} من store_returns المفتوحة
--      + أوردرات refund_pending من غير صف استرداد
--   3) refundedAmount ظاهر في totals عشان الصافي يبقى مفسّر
CREATE OR REPLACE FUNCTION public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with scoped as (
    select
      o.id,
      o.created_at,
      o.status,
      public.order_state_norm(o.status) as state,
      lower(btrim(coalesce(o.payment_status, ''))) as payment,
      o.total,
      o.cod_collected,
      o.shipping,
      o.governorate,
      coalesce(nullif(btrim(o.campaign_source), ''), 'من غير حملة') as source,
      o.product_id
    from public.landing_orders o
    where o.workspace_id = p_workspace
      -- 0342: الدالة security definer ومسموحة لـauthenticated، فمن غير الشرط ده أي مستخدم
      -- كان يقرا إيراد وأعداد أوردرات أي مساحة تانية لو معاه الـuuid. (اتقاس: 17,597 أوردر.)
      and (public.is_workspace_member(p_workspace) or current_setting('role', true) = 'service_role')
      and o.created_at >= p_from
      and o.created_at < p_to
  ),
  marked as (
    select s.*, (s.state in ('cancelled', 'shipment_returned', 'returned')) as lost from scoped s
  ),
  live as (select * from marked where not lost),
  -- 0358: «الفلوس اللي دخلت» = cod_collected المسجّل بس، مهما كانت حالة الدفع بعده.
  collected_amount as (
    select cod_collected as amount from marked
    where payment in ('paid', 'refund_pending', 'refunded') and cod_collected is not null
  ),
  collected_unknown as (
    select 1 from marked
    where payment in ('paid', 'refund_pending', 'refunded') and cod_collected is null
  ),
  -- 0359: مردود مسجّل في payment_status (مش status) وبيتخصم من الصافي.
  -- مفيش شرط على state: على الحي فيه أوردر refunded و status=returned (894) وفلوسه لازم تتخصم.
  -- مفيش خصم مزدوج: returned_paid و cancelled_paid بيشترطوا payment='paid'.
  refunded_paid as (
    select cod_collected as amount from marked
    where payment = 'refunded' and cod_collected is not null
  ),
  -- 0359: استردادات لسه ما اتنفذتش = صفوف store_returns المفتوحة + أوردرات refund_pending من غير صف استرداد.
  pending_refunds as (
    select coalesce(r.amount, 0) as amount, (r.amount is null) as unmeasured, false as without_row
    from public.store_returns r
    where r.workspace_id = p_workspace
      and r.status in ('requested', 'approved', 'received')
      and r.created_at >= p_from and r.created_at < p_to
    union all
    select coalesce(o.cod_collected, o.total, 0), (o.cod_collected is null), true
    from public.landing_orders o
    where o.workspace_id = p_workspace
      and o.created_at >= p_from and o.created_at < p_to
      and lower(btrim(coalesce(o.payment_status, ''))) = 'refund_pending'
      and not exists (select 1 from public.store_returns r2 where r2.order_id = o.id)
  ),
  -- 0344: فلوس اتحصّلت فعلًا وبعدين رجعت للعميل (مرتجع أو ملغي بعد التحصيل).
  returned_paid as (
    select coalesce(cod_collected, total) as amount from marked
    where payment = 'paid'
      and state in ('returned', 'shipment_returned')
      and coalesce(cod_collected, total) is not null
  ),
  cancelled_paid as (
    select coalesce(cod_collected, total) as amount from marked
    where payment = 'paid'
      and state = 'cancelled'
      and coalesce(cod_collected, total) is not null
  )
  select jsonb_build_object(
    'totals', jsonb_build_object(
      'orders', (select count(*) from marked),
      'lost', (select count(*) from marked where lost),
      -- بالتفصيل: ملغي لوحده، ومرتجع لوحده. جمعهم في رقم واحد كان بيسمّي ٩١ مرتجع «ملغي».
      'cancelled', (select count(*) from marked where state = 'cancelled'),
      'returned', (select count(*) from marked where state in ('shipment_returned', 'returned')),
      'counted', (select count(*) from live),
      'revenue', (select sum(total) from live where total is not null),
      'unpriced', (select count(*) from live where total is null),
      'collected', (select sum(amount) from collected_amount),
      'collectedOrders', (select count(*) from collected_amount),
      -- صفوف دخلت فلوسها من غير مبلغ مسجّل: بتتعدّ، ومش بتتحسب صفر.
      'collectedUnknown', (select count(*) from collected_unknown),
      'refundedAmount', (select coalesce(sum(amount), 0) from refunded_paid),
      'pendingRefunds', jsonb_build_object(
        'count', (select count(*) from pending_refunds),
        'amount', (select coalesce(sum(amount), 0) from pending_refunds),
        'unmeasured', (select count(*) from pending_refunds where unmeasured),
        'withoutRow', (select count(*) from pending_refunds where without_row)
      ),
      -- 0344: المحصّل اللي رجع للعميل، والصافي اللي التاجر بيمسكه فعلًا.
      'returnedAmount', (select coalesce(sum(amount), 0) from returned_paid),
      'cancelledAfterPayment', (select coalesce(sum(amount), 0) from cancelled_paid),
      'netCollected', (
        (select coalesce(sum(amount), 0) from collected_amount)
        - (select coalesce(sum(amount), 0) from returned_paid)
        - (select coalesce(sum(amount), 0) from cancelled_paid)
        - (select coalesce(sum(amount), 0) from refunded_paid)
      ),
      'shipping', (select sum(shipping) from live where shipping is not null),
      'shippingKnown', (select count(*) from live where shipping is not null)
    ),
    'byDay', coalesce((
      select jsonb_agg(row_to_json(t) order by t.key desc) from (
        select
          to_char(created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD') as key,
          to_char(created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD') as label,
          count(*) as orders,
          coalesce(sum(total) filter (where total is not null), 0) as revenue,
          count(*) filter (where total is null) as unpriced
        from live group by 1, 2
      ) t
    ), '[]'::jsonb),
    'byStatus', coalesce((
      select jsonb_agg(row_to_json(t)) from (
        select state as key, state as label, count(*) as orders,
          coalesce(sum(total) filter (where total is not null), 0) as revenue,
          count(*) filter (where total is null) as unpriced
        from marked group by state
      ) t
    ), '[]'::jsonb),
    'byPayment', coalesce((
      select jsonb_agg(row_to_json(t)) from (
        select payment as key, payment as label, count(*) as orders,
          coalesce(sum(total) filter (where total is not null), 0) as revenue,
          count(*) filter (where total is null) as unpriced
        from marked group by payment
      ) t
    ), '[]'::jsonb),
    'byGovernorate', coalesce((
      select jsonb_agg(row_to_json(t) order by t.revenue desc) from (
        select coalesce(governorate, '') as key, coalesce(nullif(governorate, ''), 'مش مسجّل') as label,
          count(*) as orders,
          coalesce(sum(total) filter (where total is not null), 0) as revenue,
          count(*) filter (where total is null) as unpriced
        from live group by 1, 2
      ) t
    ), '[]'::jsonb),
    'bySource', coalesce((
      select jsonb_agg(row_to_json(t) order by t.revenue desc) from (
        select source as key, source as label, count(*) as orders,
          coalesce(sum(total) filter (where total is not null), 0) as revenue,
          count(*) filter (where total is null) as unpriced
        from live group by source
      ) t
    ), '[]'::jsonb),
    'byProduct', coalesce((
      select jsonb_agg(row_to_json(t) order by t.revenue desc) from (
        select coalesce(product_id::text, '') as key, count(*) as orders,
          coalesce(sum(total) filter (where total is not null), 0) as revenue,
          count(*) filter (where total is null) as unpriced
        from live group by 1
      ) t
    ), '[]'::jsonb)
  );
$function$

