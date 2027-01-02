-- 0391_storefront_catalog_paging_index.rollback — rollback لفهارس كتالوج المتجر.
--
-- الفهارس دي قراية بس: إسقاطهم بيرجّع خطة الاستعلام القديمة بالحرف، ومفيش بيانات بتتغيّر.
drop index if exists public.store_products_catalog_created_idx;
drop index if exists public.store_products_catalog_name_idx;
