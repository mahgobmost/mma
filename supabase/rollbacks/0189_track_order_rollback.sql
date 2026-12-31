-- Rollback for 0189_track_order.sql.
--
-- Dropping the function takes nothing with it: it reads `landing_orders` and writes nothing, and the route
-- falls back to the read it used before — which answers «مفيش أوردر» to a customer who has one, the state
-- this migration was written to fix.
drop function if exists public.track_order(text, text, text);
