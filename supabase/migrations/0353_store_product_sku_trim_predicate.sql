-- 0353_store_product_sku_trim_predicate — تصحيح شرط الفهرس الجزئي من 0352.
--
-- 0352 حط الشرط `btrim(sku) <> ''`، وده بيستثني '   ' من الفهرس خالص — يعني مسافات بس تقدر تتكرر
-- بلا حد. القاعدة المطلوبة: '' مسموح يتكرر (منتج بلا كود)، لكن '   ' مش كود فاضي — هو قيمة، ولو
-- اتكررت لازم تتصادم.
--
-- فالتعبير btrim(lower(sku)) زي ما هو، والشرط بيرجع لـ`sku <> ''` بس.
-- النتيجة: '' وnull بره الفهرس · '   ' و' qa-x ' و'qa-x' كلهم جوّه ومتساويين بعد الـtrim.

drop index if exists store_products_workspace_sku_idx;

create unique index if not exists store_products_workspace_sku_idx
  on store_products (workspace_id, btrim(lower(sku)))
  where sku is not null and sku <> '';
