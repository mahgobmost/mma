-- 0243 — the customer's IP address stops being readable from the browser.
--
-- The builder confirmed one screen reads it (app/orders/[id]/page.tsx, the «IP» row) and is removing that row;
-- nothing else reads it — no function, no view, no export.
--
-- A column-level REVOKE alone does nothing here: `authenticated` holds a table-wide SELECT, and table grants
-- cover every column. So the table-wide SELECT goes, and every column except ip/ip_country is granted back.
-- PostgREST answers `select=*` with the granted columns only; asking for `ip` by name returns an error.
--
-- Applies to editors as well as viewers — that is the decision: the row leaves the screen for everyone.
--
-- Rollback: /downloads/0243_landing_orders_hide_ip_rollback.sql

begin;

revoke select on public.landing_orders from authenticated;
grant select (id, landing_id, name, phone, governorate, address, bundle, status, created_at, total, confirmed_at, shipped_at, delivered_at, returned_at, cancelled_at, ship_attempts, courier, cod_collected, workspace_id, notes, shipping, waybill_no, waybill_at, payment_status, viewed_at, notes_shared, campaign_source, campaign_name, session_source, session_seconds, sessions, first_seen_at, order_no, spam_at, spam_by, quantity, unit_price, source, variant_id, archived_at, payment_method, product_id, email, discount, coupon_code, fee, channel) on public.landing_orders to authenticated;

notify pgrst, 'reload schema';

commit;
