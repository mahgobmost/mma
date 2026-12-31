-- Undo 0136. The lines and the stock movements they wrote go with it; the orders stay.
drop trigger if exists order_items_stock_reverse_trg on public.landing_orders;
drop trigger if exists order_item_stock_apply_trg on public.landing_order_items;
drop function if exists public.order_items_stock_reverse();
drop function if exists public.order_item_stock_apply();
drop function if exists public.stock_take(uuid, uuid, uuid, integer, uuid);
drop table if exists public.landing_order_items;
