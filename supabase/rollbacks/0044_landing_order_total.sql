begin;
alter table landing_orders drop column if exists total;
commit;
