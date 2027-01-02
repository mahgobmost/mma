begin;
drop function if exists refund_order(uuid, numeric, text, text);
drop table if exists order_refunds;
alter table landing_orders drop constraint if exists landing_orders_refunded_total_check;
alter table landing_orders drop column if exists refunded_total;
commit;
