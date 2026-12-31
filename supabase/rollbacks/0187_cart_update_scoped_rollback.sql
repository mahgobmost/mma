-- Rollback for 0187_cart_update_scoped.sql.
--
-- Drops only the six-argument function this migration added. The four-argument `cart_update` from 0103 was
-- never removed, so the database goes back to exactly what it had before: a cart write that the storefront
-- cannot call — the state this migration was written to fix.
drop function if exists public.cart_update(text, jsonb, numeric, text, uuid, uuid);
