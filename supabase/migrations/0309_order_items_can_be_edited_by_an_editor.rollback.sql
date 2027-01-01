-- rollback 0309 — ترجع الحالة زي ما كانت (قراية بس، ومن غير trigger)
begin;
drop trigger if exists landing_order_items_total_matches on public.landing_order_items;
drop function if exists public.landing_order_items_total_matches();
drop policy if exists landing_order_items_insert on public.landing_order_items;
drop policy if exists landing_order_items_update on public.landing_order_items;
drop policy if exists landing_order_items_delete on public.landing_order_items;
commit;
