-- 0169_landing_orders_discount_rollback.sql
-- رولباك 0169: يشيل القيدين والعمودين.
--
-- تحفظ: الأعمدة هي اللي بتشيل المعلومة. بعد الرولباك الخصم بيرجع موجود في نص `bundle` بس،
-- و`coupon_code` بيضيع (٣ صفوف). لو الأعمدة اتشالت وأعيدت تاني، لازم ملء يدوي تاني —
-- الملء في 0169 مربوط بالـid ومش بيتكرر لوحده.

alter table public.landing_orders drop constraint if exists landing_orders_discount_nonneg;
alter table public.landing_orders drop constraint if exists landing_orders_discount_le_total;
alter table public.landing_orders drop column if exists discount;
alter table public.landing_orders drop column if exists coupon_code;

