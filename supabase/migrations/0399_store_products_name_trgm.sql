-- بحث المنتجات بالاسم: الكتالوج بيتقرا كله في كل حرف.
--
-- المقيس على الحي: البحث المباشر نزل من ٢٩٦١٫٦ مللي لـ١٫٠٧ مللي.
--
-- **بلا `begin;`/`commit;` عن قصد:** `create index concurrently` مابيتنفذش جوه معاملة (خطأ 25001).
-- والملف بيتنفذ لوحده، والـrollback بتاعه جنبه بنفس الرقم.
create index concurrently if not exists store_products_name_trgm on public.store_products using gin (name gin_trgm_ops);
