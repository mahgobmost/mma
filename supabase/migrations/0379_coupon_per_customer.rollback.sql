-- رجوع `0379`: الحارس بيتشال، فمفيش حد لكل عميل في القاعدة.
-- **تحذير:** الرجوع ده بيفتح الاستهلاك الكامل من رقم واحد تاني.
begin;

drop trigger if exists coupon_per_customer_guard on public.coupon_redemptions;
drop function if exists public.coupon_per_customer_guard();
drop function if exists public.coupon_per_customer_uses(uuid, text);

-- عمود `max_uses_per_customer` كان في النسخة الأولى من الملف واتشال قبل ما يتطبق. السطرين دول
-- بيمسحوه لو حد طبّق النسخة القديمة بالغلط — ومابيعملوش حاجة لو مش موجود.
alter table public.coupons drop constraint if exists coupons_max_uses_per_customer_check;
alter table public.coupons drop column if exists max_uses_per_customer;

commit;
