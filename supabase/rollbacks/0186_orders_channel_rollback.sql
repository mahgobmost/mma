-- Rollback for 0186_orders_channel.sql.
--
-- Dropping the column drops the values in it. They are derived, not authored — nothing else reads them —
-- and the orders themselves are untouched.
drop index if exists public.landing_orders_channel_idx;
alter table public.landing_orders drop constraint if exists landing_orders_channel_check;
alter table public.landing_orders drop column if exists channel;
