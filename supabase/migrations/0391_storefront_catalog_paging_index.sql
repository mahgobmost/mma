-- 0391_storefront_catalog_paging_index — فهرس كتالوج المتجر العام — الترقيم فيه بيفضل `?page=N` (قرار المالك: أرقام الصفحات هي اللي جوجل
--
-- الرقم ٠٣٩١ من صاحب النظام (٢ يناير ٢٠٢٧).
-- بيزحف عليها، ومفتاح cursor مش قابل للفهرسة كصفحة رقم N).
--
-- **مش مقيس.** اتكتب في بيئة مفيش فيها قاعدة؛ اللي بيقيسه: `EXPLAIN (ANALYZE, BUFFERS)` على
-- `store_products` لاستعلام الكتالوج قبل/بعد، عند وكيل القاعدة.
--
-- العطل اللي الفهرس ده بيقفله: الكتالوج بيقرا
--   where workspace_id = $1 and deleted_at is null and active order by created_at desc limit 24 offset N
-- ولو مفيش فهرس بنفس الترتيب، القاعدة بتقرا منتجات المتجر كلها وبتفرزها في كل صفحة — والتكلفة بتزيد
-- مع عمق الصفحة زي `OFFSET` نفسه. الفهرس الجزئي بيخدم الشرط والترتيب في نفس المشية، فالصفحة الأخيرة
-- مابتدفعش تمن اللي قبلها.
create index if not exists store_products_catalog_created_idx
  on public.store_products (workspace_id, created_at desc, id desc)
  where deleted_at is null and active;

comment on index public.store_products_catalog_created_idx is
  'كتالوج المتجر: المساحة + (created_at desc, id desc)، والصفوف المخفية والمسودة برّه الفهرس.';

-- ترتيب «الاسم» في نفس الكتالوج: نفس الشرط، عمود تاني.
create index if not exists store_products_catalog_name_idx
  on public.store_products (workspace_id, name, id)
  where deleted_at is null and active;

comment on index public.store_products_catalog_name_idx is
  'كتالوج المتجر بترتيب الاسم (?sort=name).';
