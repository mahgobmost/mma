-- Undo 0095: drop the two amount parts from landing_orders.
--
-- The columns are nullable and carry no default, so dropping them only loses the quantity and unit
-- price of orders that were corrected after the migration; the total and the order trail stay.
alter table landing_orders
  drop column if exists unit_price,
  drop column if exists quantity;
