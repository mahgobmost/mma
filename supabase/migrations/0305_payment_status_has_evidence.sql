-- 0305_payment_status_has_evidence
--
-- «مدفوع» لازم يكون له دليل: مبلغ محصّل، أو وقت تحصيل، أو طريقة دفع إلكترونية.
-- و«غير مدفوع» مايكونش عليه مبلغ محصّل. الحالتين دول كانوا ممكنين لأن الشاشة بتكتب
-- `payment_status` و`cod_collected` كل واحد لوحده.
--
-- قبل القيد، تلات صفوف حقيقية على الحي كانت بتكسر القاعدة (اتفحصت بالـaudit_log):
--
--   ١) 485df277-5cbf-46e3-b985-8df10bc8e48a (mahgobmost+voltstore، أوردر حقيقي)
--      paid + cod_collected null + paid_at null. الـaudit بيقول إن `payment_status` اتحوّل
--      من unpaid لـpaid الساعة 2026-12-31 16:11:16.695422Z. بنسجّل الوقت ده (حقيقة مسجّلة)،
--      و**مابنخترعش مبلغ** — `cod_collected` يفضل null لأنه مش مسجّل.
--
--   ٢) 7b01dcd6-8ac8-429c-8452-754ce4159593 (qa.journey.1231) — delivered + unpaid + cod 315
--   ٣) 5148249f-2c99-4992-9b9f-592b57846714 (qa.p403.1228) — delivered + unpaid + cod 570
--      الاتنين مساحات اختبار، والمبلغ متسجل إنه اتحصّل، فالحالة الصح `paid` بوقت التسليم المسجل.
--
-- Rollback: supabase/migrations/0305_payment_status_has_evidence.rollback.sql

begin;

-- (١) تصحيح البيانات: الوقت من الـaudit بالحرف، والمبلغ مايتلمسش.
update public.landing_orders
   set paid_at = '2026-12-31 16:11:16.695422+00'
 where id = '485df277-5cbf-46e3-b985-8df10bc8e48a'
   and payment_status = 'paid'
   and paid_at is null
   and coalesce(cod_collected, 0) = 0;

-- (٢) و(٣) الحالة كانت `unpaid` والفلوس متسجلة — الحالة الصح `paid` بوقت التسليم.
update public.landing_orders
   set payment_status = 'paid',
       paid_at = coalesce(paid_at, delivered_at)
 where id in ('7b01dcd6-8ac8-429c-8452-754ce4159593',
              '5148249f-2c99-4992-9b9f-592b57846714')
   and payment_status = 'unpaid'
   and coalesce(cod_collected, 0) > 0;

-- (٤) القيدين — VALID، بعد ما كل الصفوف بقت متسقة.
alter table public.landing_orders
  add constraint landing_orders_paid_has_evidence check (
    payment_status <> 'paid'
    or coalesce(cod_collected, 0) > 0
    or paid_at is not null
    or coalesce(payment_method, '') in ('online', 'wallet')
  );

alter table public.landing_orders
  add constraint landing_orders_unpaid_has_no_collection check (
    payment_status <> 'unpaid'
    or coalesce(cod_collected, 0) = 0
  );

commit;
