-- Rollback for 0176. Safe to run alone: the function is new, and the index only served it.
drop function if exists public.order_place(jsonb, integer, integer, interval);
drop index if exists public.landing_orders_ws_ip_created_idx;
