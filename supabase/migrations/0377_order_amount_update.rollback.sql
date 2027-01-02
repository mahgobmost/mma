begin;
drop function if exists public.order_amount_update(uuid, integer, numeric, numeric, text, uuid, integer);
commit;
