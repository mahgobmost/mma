drop index if exists store_products_workspace_sku_idx;

create unique index if not exists store_products_workspace_sku_idx
  on store_products (workspace_id, btrim(lower(sku)))
  where sku is not null and btrim(sku) <> '';
