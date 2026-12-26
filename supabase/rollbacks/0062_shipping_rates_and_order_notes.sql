-- Undo 0062. The two order columns are dropped with the table: both arrived in the same file, and a
-- half-applied pair is what the single-transaction rule exists to prevent.
begin;
drop table if exists shipping_rates;
alter table landing_orders drop column if exists shipping;
alter table landing_orders drop column if exists notes;
commit;
