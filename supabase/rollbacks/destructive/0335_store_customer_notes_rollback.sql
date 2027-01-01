-- DESTRUCTIVE: drops the customer notes table and everything written in it.
-- Rollback for 0335. The runner opens the transaction; this file must not open or close one.
drop table if exists store_customer_notes;
