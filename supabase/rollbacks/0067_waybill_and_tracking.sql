-- Rollback for 0067: drop the trail and the waybill columns it was built beside.
-- The orders themselves keep their status, their courier and their timestamps: those belong to 0059.
begin;

drop table if exists order_tracking_events;
drop index if exists landing_orders_waybill_unique;
alter table landing_orders drop column if exists waybill_at;
alter table landing_orders drop column if exists waybill_no;

commit;
