-- 0341 — تقرير المبيعات بيتجمّع في القاعدة، مش في الـWorker.
--
-- القياس: `/api/reports/sales` على ١٠٠ ألف أوردر = **503 بعد ٨.٣ ث** (والـWorker بيرمي بعد ١٢ ث)، وعلى
-- مساحة فاضية = 200 في ٥ ث. السبب إن الراوت كان بينزّل كل صفوف النافذة (خمس صفحات × ١٠٠٠ صف) ويجمعها
-- في الذاكرة. التجميع في القاعدة بيرجّع **صف واحد** صغير، والـWorker يصيغه بس.
--
-- الأرقام لازم تفضل هي هي، فالتعريفات اتنقلت بالحرف من `lib/cod/revenue.ts`:
--   • الضايع = `cancelled` · `shipment_returned` · `returned` (بعد التطبيع).
--   • الإيراد = مجموع `total` للأوردرات الحية اللي إجماليها مسجّل، والمجهول بيتعدّ لوحده.
--   • المحصّل = مجموع `coalesce(cod_collected, total)` للأوردرات اللي `payment_status = 'paid'` بس.
--   • اليوم بتوقيت **Africa/Cairo**.
--
-- و`lost` بيتفرّق عن `cancelled`: `/bi` كان بيجمع ملغي + مرتجع ويسميهم «ملغي».

create or replace function public.order_state_norm(raw text)
returns text
language sql
immutable
as $$
  select case lower(btrim(coalesce(raw, '')))
    when 'canceled' then 'cancelled'
    when 'تم الشحن' then 'shipped'
    when 'مسلّم' then 'delivered'
    when 'مسلم' then 'delivered'
    when 'تم التسليم' then 'delivered'
    when 'مرفوض' then 'returned'
    when 'refused' then 'returned'
    when 'مرتجع' then 'returned'
    when 'ملغي' then 'cancelled'
    when 'ملغى' then 'cancelled'
    else btrim(coalesce(raw, ''))
  end
$$;

create or replace function public.sales_report(p_workspace uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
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
      and o.created_at >= p_from
      and o.created_at < p_to
  ),
  marked as (
    select s.*, (s.state in ('cancelled', 'shipment_returned', 'returned')) as lost from scoped s
  ),
  live as (select * from marked where not lost),
  collected_amount as (
    select coalesce(cod_collected, total) as amount from marked
    where payment = 'paid' and coalesce(cod_collected, total) is not null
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
$$;

revoke all on function public.sales_report(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.sales_report(uuid, timestamptz, timestamptz) to authenticated;
