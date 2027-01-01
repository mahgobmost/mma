-- 0295 rollback: الشرط بيتشال. مفيش بيانات بتتغيّر.
begin;
alter table public.landing_orders drop constraint if exists landing_orders_total_matches_components;
commit;
