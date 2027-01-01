-- 0294 rollback: الشروط بتتشال. مفيش بيانات بتتمسح — الصفوف اللي اتقبلت وهي سالبة بتفضل زي ما هي.
begin;

alter table public.landing_orders
  drop constraint if exists landing_orders_unit_price_not_negative,
  drop constraint if exists landing_orders_total_not_negative,
  drop constraint if exists landing_orders_shipping_not_negative,
  drop constraint if exists landing_orders_discount_not_negative,
  drop constraint if exists landing_orders_total_covers_goods;

commit;
