-- Rollback for 0365. The runner opens the transaction; this file must not open or close one.
alter table order_tracking_events drop column if exists actor_label;
