-- 0263: landing_orders.fee لازم >= 0 (العمود المالي الوحيد اللي كان من غير قيد)

begin;

alter table public.landing_orders
  add constraint landing_orders_fee_nonneg check (fee is null or fee >= 0);

commit;
