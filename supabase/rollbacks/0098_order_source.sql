drop index if exists landing_orders_source_idx;
alter table landing_orders drop column if exists source;
