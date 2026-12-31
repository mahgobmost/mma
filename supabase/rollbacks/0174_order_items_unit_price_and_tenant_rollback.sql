-- 0174_order_items_unit_price_and_tenant_rollback.sql
-- بيرجّع الثغرتين: unit_price يقبل سالب، والبند يقدر يبقى في مساحة تانية.
-- مفيش begin/commit هنا.
drop trigger if exists guard_order_item_tenant on public.landing_order_items;
drop function if exists public.guard_order_item_tenant();
alter table public.landing_order_items drop constraint if exists landing_order_items_unit_price_nonneg;
