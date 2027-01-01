-- 0306_refund_sync_keeps_the_evidence
--
-- `0305` بيطلب إن «مدفوع» يكون له دليل (`cod_collected > 0` أو `paid_at` أو طريقة دفع إلكترونية).
-- وفيه كاتب تاني لـ`payment_status` غير إجراء التحصيل: الـtrigger `sync_order_refund_state` على
-- `store_returns`، وبيحوّل الحالة في اتجاهين:
--
--   • كل اللي دخل رجع            → 'refunded'
--   • الرد بقى جزئي بعد ما كان كامل → 'paid'
--
-- الاتجاه التاني هو المشكلة: ممكن يرجّع صف لـ'paid' وهو **بلا دليل** — أوردر `delivered` و
-- `cod_collected` فاضي و`paid_at` فاضي (وده ممكن: `v_cap` بياخد `total` لما الحالة `delivered`
-- حتى لو العمود فاضي). النتيجة: تعديل مبلغ الرد كان هيفشل بقيد `0305`.
--
-- الإصلاح: لما الـtrigger يرجّع الحالة لـ'paid'، يسجّل `paid_at` كمان لو فاضي. القيد بيفضل زي ما هو،
-- والوقت اللي بيتسجل هو لحظة التصحيح نفسها (نفس فلسفة `0305`: مسجّل، مش مخترع).
--
-- Rollback: supabase/migrations/0306_refund_sync_keeps_the_evidence.rollback.sql

begin;

create or replace function public.sync_order_refund_state()
returns trigger
language plpgsql
security definer
set search_path to 'public'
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

  -- بالظبط: كل اللي دخل رجع. جزئي بيفضل 'paid' والفرق بيتقال في صفحة الأوردر.
  if v_cap > 0 and v_refunded = v_cap and v_order.payment_status is distinct from 'refunded' then
    update public.landing_orders set payment_status = 'refunded' where id = new.order_id;
  -- وتصحيح المبلغ لتحت بيرجّع الحالة: الرد بقى جزئي، فالأوردر مش «مردود بالكامل» تاني.
  elsif v_cap > 0 and v_refunded < v_cap and v_order.payment_status = 'refunded' then
    -- 0306: الرجوع لـ'paid' لازم يسيب دليل وراه، وإلا قيد 0305 هيرفض التعديل.
    update public.landing_orders
       set payment_status = 'paid',
           paid_at = coalesce(paid_at, now())
     where id = new.order_id;
  end if;

  return null;
end
$function$;

commit;
