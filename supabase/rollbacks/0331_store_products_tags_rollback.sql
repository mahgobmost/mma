-- Rollback for 0190: the tags column and its index. The runner opens the transaction; this file
-- must not open or close one of its own.
drop index if exists store_products_tags_idx;
alter table store_products drop column if exists tags;
