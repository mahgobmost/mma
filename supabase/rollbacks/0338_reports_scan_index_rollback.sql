-- Rollback for 0338. The runner opens the transaction; this file must not open or close one.
drop index if exists landing_orders_workspace_created_idx;
