begin;
drop trigger if exists coupon_per_customer_guard on public.coupon_redemptions;
drop function if exists public.coupon_per_customer_guard();
alter table public.coupons drop constraint if exists coupons_max_uses_per_customer_check;
alter table public.coupons drop column if exists max_uses_per_customer;
commit;
