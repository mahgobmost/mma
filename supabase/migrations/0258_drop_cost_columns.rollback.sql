-- 0258 rollback: إرجاع العمودين (فاضيين) + قيودهم
-- البيانات مش بترجع — هي في product_costs وفي نسخة pre_0258.

begin;

alter table public.store_products add column if not exists cost numeric;
alter table public.store_products drop constraint if exists store_products_cost_check;
alter table public.store_products add constraint store_products_cost_check check (cost is null or cost >= 0);

alter table public.store_variants add column if not exists cost numeric;
alter table public.store_variants drop constraint if exists store_variants_cost_check;
alter table public.store_variants add constraint store_variants_cost_check check (cost is null or cost >= 0);

commit;
