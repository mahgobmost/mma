begin;
alter table public.landing_orders drop constraint if exists landing_orders_fee_nonneg;
commit;
