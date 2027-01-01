-- 0352_store_product_sku_trim — الـSKU الفريد بيتقارن بعد trim، والمسافات مش كود.
--
-- 0351 حط الفهرس على lower(sku) بشرط sku <> ''. المشكلة: '   ' (مسافات) بتعدّي الشرط،
-- فبتسمح بصفين «فاضيين» يتكرروا. والـSKU هو الحارس الأخير لأي طريق كتابة، فالمسافات بس مش كود منتج.
--
-- الفهرسة بقت على btrim(lower(sku)) وشرطها btrim(sku) <> '' — فـ' qa-x ' و'qa-x' بيتصادموا،
-- و'' و'   ' وnull كلهم بره الفهرس.

drop index if exists store_products_workspace_sku_idx;

create unique index if not exists store_products_workspace_sku_idx
  on store_products (workspace_id, btrim(lower(sku)))
  where sku is not null and btrim(sku) <> '';

