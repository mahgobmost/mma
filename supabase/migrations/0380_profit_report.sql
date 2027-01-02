-- 0380_profit_report — ربح الفترة في القاعدة، مرة واحدة، بلا سقف صفوف.
--
-- **المشكلة اللي بتحلها:** `app/api/reports/profit/route.ts` بيقرا 5 صفحات × 1000 صف
-- (`PAGE=1000`, `MAX_PAGES=5`) وبعدها بيرفع `capped: true`. على مساحة فيها 100,000 أوردر،
-- التقرير بيحسب على 5% من الفترة. الرقم على الشاشة بيقول «جزء»، لكن التاجر بيقرا رقم.
-- الحساب كله هنا: نفس المدخلات، صفر نقل صفوف، والرقم بيغطي الفترة كلها.
--
-- **التعريفات مش جديدة** — كل واحدة موجودة في الكود، والملف ده بينقلها لمكان واحد:
--   • التحصيل (`lib/cod/revenue.ts:110 isCollected`): `payment_status in ('paid','refund_pending','refunded')`
--     و**المبلغ المكتوب** `cod_collected`. **مفيش سقوط على `total`** (قرار المالك 2027-01-02):
--     إجمالي الفاتورة مش دليل إن فلوس دخلت. الحالة بتقول دخل ومفيش مبلغ → `collection_unknown`.
--   • المردود (`lib/reports/sales-refunds.ts`): `store_returns.status='refunded'`، ونافذة التقرير
--     هي نافذة **الأوردر** (`landing_orders.created_at`) مش `refunded_at`.
--   • التكلفة: سطور الأوردر × `product_costs.cost`. **السعر الحالي بس** — `product_costs` مفيش فيه
--     `valid_from`، فتكلفة أوردر قديم بتتحسب بسعر النهاردة. ده قيد مسجّل، مش رقم مخترع.
--     أوردر من غير سطور = تكلفة **مش مقاسة** (null)، مش صفر.
--   • الشحن: `coalesce(shipping_cost, shipping)` — الفعلي اللي الشركة خدته لو مسجّل (0336)،
--     وإلا اللي اتحصّل من العميل. الاتنين مش ربح، والفرق بينهم مكسب وهمي.
--   • العمولة (قرار المالك 2027-01-02، بعد تصحيح): **`landing_orders.fee` المسجّلة على الأوردر
--     هي الحقيقة** — 102,633 أوردر عليهم قيمة، ودي اللي العميل دفعها. الإعداد
--     (`report_finance_settings` ثم `store_shipping_rules.cod_fee` ثم افتراضي المنصة 15.00)
--     **بديل بس لما مفيش `fee` مسجّلة خالص**. و`fee = 0.00` مع مستأجر مالوش إعداد **مش «مجانًا»
--     ومش «15»** — دي **مش معروفة**، بتتعدّ في `fee_unconfigured_orders`، والرقم مايتحوّلش ولا يتشال.
--
-- **قاعدة الأرقام:** كل مكوّن ناقص = `null` مع عدّاد. مفيش صفر مكان مجهول، والمجاميع بتجمع
-- المعروف بس وبتقول كام أوردر اتشال (`unmeasured`).
--
-- Rollback: supabase/migrations/0380_profit_report.rollback.sql

create or replace function public.profit_report(
  p_workspace_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  orders_total bigint,
  collected numeric,
  collected_orders bigint,
  collection_unknown bigint,
  refunded numeric,
  refunded_orders bigint,
  refunded_unknown bigint,
  cost numeric,
  cost_orders bigint,
  shipping numeric,
  shipping_orders bigint,
  shipping_basis_carrier bigint,
  cod_fee numeric,
  cod_fee_orders bigint,
  fee_recorded_orders bigint,
  fee_unconfigured_orders bigint,
  fee_fallback_orders bigint,
  fee_unset_orders bigint,
  fee_source text,
  fee_percent numeric,
  fee_fixed numeric,
  margin numeric,
  measured bigint,
  unmeasured bigint
)
language sql
stable
security invoker
set search_path = public
as $$
with cfg as (
  select
    s.workspace_id is not null as has_settings,
    s.cod_fee_percent as settings_percent,
    s.cod_fee_fixed as settings_fixed,
    r.workspace_id is not null and r.cod_fee is not null as has_rule,
    r.cod_fee as rule_fee
  from (select 1) one
  left join report_finance_settings s on s.workspace_id = p_workspace_id
  left join store_shipping_rules r on r.workspace_id = p_workspace_id
),
fee_cfg as (
  select
    (has_settings or has_rule) as configured,
    case
      when has_settings then 'report_finance_settings'
      when has_rule then 'shipping_rules'
      else 'platform_default'
    end as fallback_source,
    case when has_settings then settings_percent else 0::numeric end as percent,
    case
      when has_settings then settings_fixed
      when has_rule then rule_fee
      else 15.00::numeric
    end as fixed
  from cfg
),
win as (
  select o.id, o.payment_status, o.cod_collected, o.shipping, o.shipping_cost, o.fee
  from landing_orders o
  where o.workspace_id = p_workspace_id
    and o.created_at >= p_from
    and o.created_at < p_to
),
ref as (
  select r.order_id,
         sum(r.amount) as amount,
         count(*) filter (where r.amount is null) as missing
  from store_returns r
  join landing_orders o on o.id = r.order_id
  where r.workspace_id = p_workspace_id
    and r.status = 'refunded'
    and o.created_at >= p_from
    and o.created_at < p_to
  group by r.order_id
),
li as (
  select x.order_id,
         count(*) as n,
         count(*) filter (where pc.cost is null) as unpriced,
         sum(x.qty * pc.cost) as cost
  from (
    select i.order_id, i.workspace_id, i.product_id, i.variant_id, i.qty
    from landing_order_items i
    join landing_orders o on o.id = i.order_id
    where i.workspace_id = p_workspace_id
      and o.created_at >= p_from
      and o.created_at < p_to
  ) x
  left join product_costs pc
    on pc.workspace_id = x.workspace_id
   and ((x.variant_id is not null and pc.variant_id = x.variant_id)
     or (x.variant_id is null and pc.product_id = x.product_id))
  group by x.order_id
),
base as (
  select
    w.id,
    w.payment_status in ('paid', 'refund_pending', 'refunded') as is_collected,
    w.cod_collected::numeric as cod_collected,
    coalesce(rf.amount, 0)::numeric as refunded,
    coalesce(rf.missing, 0) > 0 as refund_unknown,
    case when coalesce(l.n, 0) > 0 and coalesce(l.unpriced, 0) = 0 then l.cost::numeric end as cost,
    coalesce(w.shipping_cost, w.shipping)::numeric as shipping,
    w.shipping_cost is not null as shipping_carrier,
    w.fee::numeric as fee_recorded
  from win w
  left join ref rf on rf.order_id = w.id
  left join li l on l.order_id = w.id
),
per as (
  select
    b.*,
    case
      when b.is_collected then b.cod_collected
    end as collected,
    case
      when not b.is_collected then null
      -- المسجّلة أولًا. صفر مسجّل مع إعداد موجود = مجانًا (رقم حقيقي).
      when b.fee_recorded is not null and (b.fee_recorded <> 0 or f.configured) then b.fee_recorded
      -- صفر مسجّل ومفيش إعداد خالص = مش معروف، مش صفر ومش 15.
      when b.fee_recorded = 0 and not f.configured then null
      when f.percent is not null and f.fixed is not null
        then round((b.cod_collected * f.percent) / 100 + f.fixed, 2)
      else null
    end as fee,
    case
      when not b.is_collected then null
      when b.fee_recorded is not null and (b.fee_recorded <> 0 or f.configured) then 'order'
      when b.fee_recorded = 0 and not f.configured then 'order_zero_unconfigured'
      when f.percent is not null and f.fixed is not null then f.fallback_source
      else 'fee_unset'
    end as fee_src
  from base b
  cross join fee_cfg f
),
calc as (
  select
    p.*,
    case
      when p.collected is null or p.refund_unknown then null
      else round(p.collected - p.refunded, 2)
    end as net
  from per p
)
select
  count(*) as orders_total,
  round(sum(c.collected), 2) as collected,
  count(c.collected) as collected_orders,
  count(*) filter (where c.is_collected and c.cod_collected is null) as collection_unknown,
  round(sum(c.refunded), 2) as refunded,
  count(*) filter (where c.refunded > 0) as refunded_orders,
  count(*) filter (where c.refund_unknown) as refunded_unknown,
  round(sum(c.cost), 2) as cost,
  count(c.cost) as cost_orders,
  round(sum(c.shipping), 2) as shipping,
  count(c.shipping) as shipping_orders,
  count(*) filter (where c.shipping_carrier) as shipping_basis_carrier,
  round(sum(c.fee), 2) as cod_fee,
  count(c.fee) as cod_fee_orders,
  count(*) filter (where c.fee_src = 'order') as fee_recorded_orders,
  count(*) filter (where c.fee_src = 'order_zero_unconfigured') as fee_unconfigured_orders,
  count(*) filter (where c.fee_src in ('report_finance_settings', 'shipping_rules', 'platform_default')) as fee_fallback_orders,
  count(*) filter (where c.fee_src = 'fee_unset') as fee_unset_orders,
  case
    when count(*) filter (where c.fee_src = 'order_zero_unconfigured') > 0
     and count(*) filter (where c.fee_src in ('report_finance_settings', 'shipping_rules', 'platform_default')) = 0
      then 'order_zero_unconfigured'
    when count(*) filter (where c.fee_src = 'fee_unset') > 0
     and count(*) filter (where c.fee_src in ('report_finance_settings', 'shipping_rules', 'platform_default', 'order_zero_unconfigured')) = 0
      then 'settings_unset'
    when count(*) filter (where c.fee_src = 'order') > 0
     and count(*) filter (where c.fee_src <> 'order') = 0
      then 'order'
    when count(*) filter (where c.fee_src in ('report_finance_settings', 'shipping_rules', 'platform_default')) > 0
     and count(*) filter (where c.fee_src = 'order_zero_unconfigured') = 0
     and count(*) filter (where c.fee_src = 'order') = 0
      then (select fallback_source from fee_cfg)
    when count(c.fee_src) = 0 then (select fallback_source from fee_cfg)
    else 'mixed'
  end as fee_source,
  (select percent from fee_cfg) as fee_percent,
  (select fixed from fee_cfg) as fee_fixed,
  round(sum(case
    when c.net is not null and c.cost is not null and c.shipping is not null and c.fee is not null
      then c.net - c.cost - c.shipping - c.fee
  end), 2) as margin,
  count(*) filter (where c.net is not null and c.cost is not null and c.shipping is not null and c.fee is not null) as measured,
  count(*) filter (where c.net is null or c.cost is null or c.shipping is null or c.fee is null) as unmeasured
from calc c;
$$;

comment on function public.profit_report(uuid, timestamptz, timestamptz) is
  'ربح الفترة: المحصّل المسجّل ناقص المردود ناقص التكلفة والشحن والعمولة. كل مكوّن مجهول = null مع عدّاد. العمولة = landing_orders.fee المسجّلة، والإعداد/platform_default بديل بس لما مفيش fee مسجّلة؛ صفر مسجّل بلا إعداد = مش معروف (fee_unconfigured_orders). التكلفة بسعر product_costs الحالي — مفيش تاريخ أسعار.';

revoke all on function public.profit_report(uuid, timestamptz, timestamptz) from public;
revoke all on function public.profit_report(uuid, timestamptz, timestamptz) from anon;
grant execute on function public.profit_report(uuid, timestamptz, timestamptz) to authenticated;
