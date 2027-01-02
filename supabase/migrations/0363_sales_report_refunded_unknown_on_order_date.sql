-- 0363_sales_report_refunded_unknown_on_order_date.sql
-- نفس رد sales_report بالحرف (كل الأرقام والترتيب)، بقراية واحدة من landing_orders
-- وبتجميعات hash بدل sort/CTE متكررة.
-- القديم على qa.scale.0101b: 1,952,313 صف عبر الـCTEs · shared hit 12,866 · temp read 26,203 · 1,441 ms.
-- الحارس (0342) وحقول 0344 و0359 زي ما هي.
-- 0363: refundedUnknown وpendingRefunds على تاريخ الأوردر (نفس أساس refundedAmount) (عدد المرتجعات المنفّذة اللي مالهاش مبلغ مسجّل) — إضافة حقل بس، مفيش رقم قديم بيتغير.
create or replace function public.sales_report(p_workspace uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
set work_mem = '64MB'
as $$
  with base as (
    select
      o.id,
      o.created_at,
      public.order_state_norm(o.status) as state,
      lower(btrim(coalesce(o.payment_status, ''))) as payment,
      o.total,
      o.cod_collected,
      o.shipping,
      coalesce(o.governorate, '') as gov_key,
      coalesce(nullif(btrim(o.campaign_source), ''), 'من غير حملة') as source,
      coalesce(o.product_id::text, '') as prod_key
    from public.landing_orders o
    where o.workspace_id = p_workspace
      and (public.is_workspace_member(p_workspace) or current_setting('role', true) = 'service_role')
      and o.created_at >= p_from
      and o.created_at < p_to
  ),
  scoped as (
    select b.*, (b.state in ('cancelled', 'shipment_returned', 'returned')) as lost from base b
  ),
  by_day as (
    select to_char(created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD') as k,
           count(*) as orders, sum(total) as revenue, count(*) filter (where total is null) as unpriced
    from scoped where not lost group by 1
  ),
  by_status as (
    select state as k, count(*) as orders, sum(total) as revenue, count(*) filter (where total is null) as unpriced
    from scoped group by 1
  ),
  by_payment as (
    select payment as k, count(*) as orders, sum(total) as revenue, count(*) filter (where total is null) as unpriced
    from scoped group by 1
  ),
  by_gov as (
    select gov_key as k, count(*) as orders, sum(total) as revenue, count(*) filter (where total is null) as unpriced
    from scoped where not lost group by 1
  ),
  by_src as (
    select source as k, count(*) as orders, sum(total) as revenue, count(*) filter (where total is null) as unpriced
    from scoped where not lost group by 1
  ),
  by_prod as (
    select prod_key as k, count(*) as orders, sum(total) as revenue, count(*) filter (where total is null) as unpriced
    from scoped where not lost group by 1
  ),
  tot as (
    select
      count(*) as orders,
      count(*) filter (where lost) as lost_n,
      count(*) filter (where state = 'cancelled') as cancelled_n,
      count(*) filter (where state in ('shipment_returned', 'returned')) as returned_n,
      count(*) filter (where not lost) as live_orders,
      sum(total) filter (where not lost) as live_revenue,
      count(*) filter (where not lost and total is null) as live_unpriced,
      sum(cod_collected) filter (where payment in ('paid', 'refund_pending', 'refunded') and cod_collected is not null) as collected_sum,
      count(*) filter (where payment in ('paid', 'refund_pending', 'refunded') and cod_collected is not null) as collected_orders,
      count(*) filter (where payment in ('paid', 'refund_pending', 'refunded') and cod_collected is null) as collected_unknown,
      sum(cod_collected) filter (where payment = 'refunded' and cod_collected is not null) as refunded_sum,
      sum(coalesce(cod_collected, total)) filter (where payment = 'paid' and state in ('returned', 'shipment_returned') and coalesce(cod_collected, total) is not null) as returned_sum,
      sum(coalesce(cod_collected, total)) filter (where payment = 'paid' and state = 'cancelled' and coalesce(cod_collected, total) is not null) as cancelled_sum,
      sum(shipping) filter (where not lost and shipping is not null) as shipping_sum,
      count(*) filter (where not lost and shipping is not null) as shipping_known
    from scoped
  ),
  pending as (
    -- 0363: نفس أساس التاريخ (تاريخ الأوردر) — مش تاريخ صف الاسترداد.
    select coalesce(r.amount, 0) as amount, (r.amount is null) as unmeasured, false as without_row
    from public.store_returns r
    join public.landing_orders o on o.id = r.order_id
    where r.workspace_id = p_workspace
      and r.status in ('requested', 'approved', 'received')
      and o.created_at >= p_from and o.created_at < p_to
    union all
    select coalesce(s.cod_collected, s.total, 0), (s.cod_collected is null), true
    from scoped s
    where s.payment = 'refund_pending'
      and not exists (select 1 from public.store_returns r2 where r2.order_id = s.id)
  ),
  pr as (
    select count(*) as cnt, coalesce(sum(amount), 0) as amt,
           count(*) filter (where unmeasured) as unmeasured,
           count(*) filter (where without_row) as without_row
    from pending
  ),
  -- 0363: نفس مجموعة صفوف refundedAmount بالحرف (نفس الـfilter) — بس count بدل sum.
  -- refundedAmount = sum(cod_collected) filter (payment='refunded' and cod_collected is not null)
  -- refundedUnknown = count(*) filter (payment='refunded' and cod_collected is null)
  -- الاتنين على تاريخ الأوردر (scoped) — نفس الأساس، فمفيش صف يدخل في واحد ومش في التاني.
  ru as (
    select count(*) filter (where payment = 'refunded' and cod_collected is null) as refunded_unknown
    from scoped
  )
  select jsonb_build_object(
    'totals', (
      select jsonb_build_object(
        'orders', orders,
        'lost', lost_n,
        'cancelled', cancelled_n,
        'returned', returned_n,
        'counted', live_orders,
        'revenue', live_revenue,
        'unpriced', live_unpriced,
        'collected', collected_sum,
        'collectedOrders', collected_orders,
        'collectedUnknown', collected_unknown,
        'refundedAmount', coalesce(refunded_sum, 0),
        'refundedUnknown', (select refunded_unknown from ru),
        'pendingRefunds', (select jsonb_build_object('count', cnt, 'amount', amt, 'unmeasured', unmeasured, 'withoutRow', without_row) from pr),
        'returnedAmount', coalesce(returned_sum, 0),
        'cancelledAfterPayment', coalesce(cancelled_sum, 0),
        'netCollected', (coalesce(collected_sum, 0) - coalesce(returned_sum, 0) - coalesce(cancelled_sum, 0) - coalesce(refunded_sum, 0)),
        'shipping', shipping_sum,
        'shippingKnown', shipping_known
      )
      from tot
    ),
    'byDay', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'label', k, 'orders', orders, 'revenue', coalesce(revenue, 0), 'unpriced', unpriced) order by k desc)
      from by_day
    ), '[]'::jsonb),
    'byStatus', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'label', k, 'orders', orders, 'revenue', coalesce(revenue, 0), 'unpriced', unpriced))
      from by_status
    ), '[]'::jsonb),
    'byPayment', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'label', k, 'orders', orders, 'revenue', coalesce(revenue, 0), 'unpriced', unpriced))
      from by_payment
    ), '[]'::jsonb),
    'byGovernorate', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'label', coalesce(nullif(k, ''), 'مش مسجّل'), 'orders', orders, 'revenue', coalesce(revenue, 0), 'unpriced', unpriced) order by coalesce(revenue, 0) desc, k)
      from by_gov
    ), '[]'::jsonb),
    'bySource', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'label', k, 'orders', orders, 'revenue', coalesce(revenue, 0), 'unpriced', unpriced) order by coalesce(revenue, 0) desc, k)
      from by_src
    ), '[]'::jsonb),
    'byProduct', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'orders', orders, 'revenue', coalesce(revenue, 0), 'unpriced', unpriced) order by coalesce(revenue, 0) desc, k)
      from by_prod
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.sales_report(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.sales_report(uuid, timestamptz, timestamptz) to authenticated;
