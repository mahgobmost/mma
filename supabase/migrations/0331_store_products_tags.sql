-- 0190 — a product carries the merchant's own tags.
--
-- A collection is one shelf with a name the storefront shows; a tag is the merchant's own filing, and
-- a product can sit in several at once («صيف», «هدايا», «باقي قليل»). It is a plain text array on the
-- product row: nothing on the storefront reads it, so nothing about the storefront changes.
--
-- Written by the signed-in editor through the existing update policy (`store_products_update`,
-- `is_workspace_editor`), so no new policy and no new grant: the same people who may edit the product
-- may file it.
begin;

alter table store_products
  add column if not exists tags text[] not null default '{}';

comment on column store_products.tags is
  'وسوم المتجر على المنتج — تصنيف حر للتاجر، مش ظاهر في واجهة المتجر.';

-- The filter asks «المنتجات اللي عليها الوسم ده», which is a containment question, so the index is a
-- GIN over the array rather than a btree over the column.
create index if not exists store_products_tags_idx
  on store_products using gin (tags);

commit;
