-- 0350_reconciliation_report — المطابقة بتتحسب في القاعدة بمرور واحد.
--
-- السبب مقيس: `/api/reports/reconciliation` بينزّل صفوف النافذة كلها (أوردرات + مرتجعات + كوبونات)
-- ويجمّعها في الـWorker. على ١٠٠ ألف أوردر الصفحة بتاخد ٨–١٠ ثواني، والـWorker بيرمي بعد ١٢.
-- والتجميع نفسه في القاعدة (count/sum على نفس النافذة) **١,٤٤٣ مللي مرة واحدة** — مش ١٠٠ رحلة.
--
-- **التعريفات مش هنا.** «اتحصّل» و«ضايع» و«في الطريق» معرّفين في `lib/cod/revenue.ts` (`splitMoney`)،
-- والدالة دي بتنقل نفس القواعد بالحرف عشان تبقى الأرقام هي هي:
--   • الفلوس فين بتحدده **الدفع** مش الشحنة: `payment_status = 'paid'` → «اتحصّل»، وإلا حالة ضايعة →
--     «ضايع»، وإلا «في الطريق».
--   • «اتحصّل» = `coalesce(cod_collected, total)`؛ الصف المدفوع اللي مفيش له مبلغ بيتعدّ في `unmeasured`
--     ومش بيتحسب صفر.
--   • الشحن بيتجمع للمدفوع بس.
--   • الضايع = `cancelled` · `shipment_returned` · `returned` بعد `order_state_norm` (من `0341`).
--   • المردود بيتحدد بأوردره: نافذة المرتجعات هي نافذة **الأوردر** نفسه، مش تاريخ تسجيل المرتجع.
--
-- الدالة `stable` و`security definer` زي `sales_report` (`0341`): قراية بس، وبتتحكم فيها سياسات
-- الجداول على مستوى الصف من خلال `security definer` + `search_path` مثبّت.
--
-- **الراوت مش معتمد عليها:** لو الدالة مش موجودة (قاعدة قديمة) الراوت بيرجع لمسار الصفوف ويقول كده
-- في `timing` و`source`. فالنشر مش بيتوقف على الميجريشن ده.
--
-- Rollback: supabase/migrations/0350_reconciliation_report.rollback.sql

create or replace function public.reconciliation_report(p_workspace uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  -- الحماية أولًا، و**في كل CTE بيقرا** — مش في الأول بس.
  --
  -- الدالة `security definer`، و`p_workspace` بتيجي من برّه: من غير الشرط ده أي مستخدم مسجّل يقدر
  -- يبعت uuid أي متجر ويقرا أرقامه (نفس ثقب `0342`). الشرط واحد (`allowed`)، وكل قراية بتشارك فيه —
  -- لأن حماية في أول CTE بس كانت هتسيب `returns_scope` و`coupons_scope` مكشوفين.
  with allowed as (
    select public.is_workspace_member(p_workspace) as ok
  ),
  scoped as (
    select
      o.id,
      public.order_state_norm(o.status) as state,
      lower(btrim(coalesce(o.payment_status, ''))) as payment,
      o.total,
      o.cod_collected,
      o.shipping
    from public.landing_orders o
    cross join allowed a
    where a.ok
      and o.workspace_id = p_workspace
      and o.created_at >= p_from
      and o.created_at < p_to
  ),
  marked as (
    select
      s.*,
      (s.payment = 'paid') as paid,
      (s.state in ('cancelled', 'shipment_returned', 'returned')) as lost,
      (s.state in ('delivered')) as delivered,
      (s.state in ('new', 'confirmed', 'preparing', 'awaiting_shipment', 'shipped', 'return_requested', 'returning')) as moving,
      coalesce(s.cod_collected, s.total) as collected_amount
    from scoped s
  ),
  returns_scope as (
    select r.id, r.order_id, r.status, r.amount
    from public.store_returns r
    join public.landing_orders o on o.id = r.order_id
    cross join allowed a
    where a.ok
      and r.workspace_id = p_workspace
      and o.created_at >= p_from
      and o.created_at < p_to
  ),
  coupons_scope as (
    select c.id, c.amount
    from public.coupon_redemptions c
    cross join allowed a
    where a.ok
      and c.workspace_id = p_workspace
      and c.created_at >= p_from
      and c.created_at < p_to
  ),
  by_status as (
    select m.state as key, count(*) as orders, coalesce(sum(coalesce(m.total, 0)), 0) as total
    from marked m
    group by m.state
  )
  select jsonb_build_object(
    'period', jsonb_build_object(
      'orders', (select count(*) from marked),
      'total', (select coalesce(sum(coalesce(total, 0)), 0) from marked)
    ),
    -- الصناديق: كل أوردر في صندوق واحد بالظبط، و«اتحصّل» بيتحدد بالدفع.
    'boxes', jsonb_build_object(
      'collected', jsonb_build_object(
        'count', (select count(*) from marked where paid),
        'amount', (select coalesce(sum(collected_amount), 0) from marked where paid and collected_amount is not null),
        'shipping', (select coalesce(sum(coalesce(shipping, 0)), 0) from marked where paid),
        -- مدفوع من غير مبلغ مكتوب: مش صفر، ومش داخل في المبلغ.
        'unmeasured', (select count(*) from marked where paid and collected_amount is null)
      ),
      'onTheRoad', jsonb_build_object(
        'count', (select count(*) from marked where not paid and not lost),
        'amount', (select coalesce(sum(coalesce(total, 0)), 0) from marked where not paid and not lost)
      ),
      'lost', jsonb_build_object(
        'count', (select count(*) from marked where not paid and lost),
        'amount', (select coalesce(sum(coalesce(total, 0)), 0) from marked where not paid and lost)
      ),
      -- اتدفع قبل ما الشحنة تخرج: في صندوق «اتحصّل» (الدفع هو الحاكم) وبيتسمّى هنا كمان.
      'paidNotDelivered', jsonb_build_object(
        'count', (select count(*) from marked where paid and not delivered),
        'amount', (select coalesce(sum(coalesce(total, 0)), 0) from marked where paid and not delivered)
      ),
      -- حالات الشاشة مش عارفاها: بتتعرض بأسمائها بدل ما تتخمّن.
      'unknownStates', (
        select coalesce(jsonb_agg(distinct m.state), '[]'::jsonb)
        from marked m
        where not m.delivered and not m.moving and not m.lost
      )
    ),
    'byStatus', (
      select coalesce(jsonb_agg(jsonb_build_object('key', b.key, 'orders', b.orders, 'total', b.total) order by b.orders desc), '[]'::jsonb)
      from by_status b
    ),
    'returns', jsonb_build_object(
      'count', (select count(*) from returns_scope),
      -- أوردرات «رجع» اللي مالهاش سجل مرتجع: العطل اللي الشاشة دي موجودة عشان تكشفه.
      'returnedWithoutRecord', (
        select count(*)
        from marked m
        where m.state = 'returned'
          and not exists (select 1 from returns_scope r where r.order_id = m.id)
      ),
      'ordersWithReturn', (select count(distinct r.order_id) from returns_scope r),
      'refunded', jsonb_build_object(
        'count', (select count(*) from returns_scope where status = 'refunded' and amount is not null),
        'amount', (select coalesce(sum(amount), 0) from returns_scope where status = 'refunded' and amount is not null),
        -- مردود من غير مبلغ: الخصم أقل من الحقيقة بعدد الصفوف دي.
        'unmeasured', (select count(*) from returns_scope where status = 'refunded' and amount is null)
      ),
      'pending', (select count(*) from returns_scope where status <> 'refunded')
    ),
    'coupons', jsonb_build_object(
      'count', (select count(*) from coupons_scope),
      'amount', (select coalesce(sum(coalesce(amount, 0)), 0) from coupons_scope)
    )
  )
$$;

comment on function public.reconciliation_report(uuid, timestamptz, timestamptz) is
  'مطابقة الأوردرات مع الدفاتر بمرور واحد. التعريفات في lib/cod/revenue.ts — الدالة بتنقلها بالحرف.';

revoke all on function public.reconciliation_report(uuid, timestamptz, timestamptz) from public;
grant execute on function public.reconciliation_report(uuid, timestamptz, timestamptz) to authenticated;
