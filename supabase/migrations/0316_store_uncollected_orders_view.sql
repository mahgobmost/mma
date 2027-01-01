-- 0316: قايمة «فلوس لسه مستحقة على أوردرات متسلّمة» لصاحب المتجر.
-- الفيو بيشتغل بصلاحية اللي بيقرا (security_invoker = true)، فـ RLS بتاعة
-- landing_orders و store_returns بتتطبّق على كل مستخدم عادي — مفيش تسريب بين المساحات.
-- مابيغيّرش أي بيانات: قراءة بس.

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
  and greatest(o.total - coalesce(o.cod_collected, 0)
                       - coalesce(r.refunded, 0), 0) > 0;

comment on view public.v_store_uncollected is
  'أوردرات متسلّمة لسه فيها فلوس مستحقة (المحصّل + المرتجع أقل من الإجمالي)، مع عدد الأيام من التسليم.';

revoke all on public.v_store_uncollected from anon;
grant select on public.v_store_uncollected to authenticated;
