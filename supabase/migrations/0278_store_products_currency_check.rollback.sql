-- 0278 rollback
begin;
alter table public.store_products drop constraint if exists store_products_currency_check;
alter table public.store_products alter column currency drop default;
commit;
