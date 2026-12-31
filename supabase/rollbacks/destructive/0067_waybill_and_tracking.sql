-- DESTRUCTIVE: drops order_tracking_events. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Rollback for 0067: drop the trail and the waybill columns it was built beside.
-- The orders themselves keep their status, their courier and their timestamps: those belong to 0059.

drop table if exists order_tracking_events;
drop index if exists landing_orders_waybill_unique;
alter table landing_orders drop column if exists waybill_at;
alter table landing_orders drop column if exists waybill_no;

