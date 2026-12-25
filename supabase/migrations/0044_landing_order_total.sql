-- The order form shows a running total, so the order carries the total it was placed at.
begin;
alter table landing_orders add column if not exists total int;
commit;
