-- rollback 0304: يشيل الـtrigger والدالتين. مفيش صف بيتلمس.
begin;

drop trigger if exists landing_orders_price_from_catalog on public.landing_orders;
drop trigger if exists landing_orders_total_matches_lines on public.landing_orders;
drop function if exists public.landing_orders_price_from_catalog();
drop function if exists public.landing_orders_total_matches_lines();

commit;
