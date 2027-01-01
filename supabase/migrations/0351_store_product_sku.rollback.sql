-- Rollback for 0351. The runner opens the transaction; this file must not open or close one.
drop index if exists store_products_workspace_sku_idx;
alter table store_products drop column if exists sku;
