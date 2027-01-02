-- Rollback for 0364. The runner opens the transaction; this file must not open or close one.
drop table if exists product_price_changes;
