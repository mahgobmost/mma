-- بحث الأوردرات باللي اتباع: `bundle` فيه اسم المنتج والخيار، و`coalesce` عشان الصفوف اللي مالها بند ماتخرجش من الفهرس.
--
-- المقيس على الحي: البحث المباشر نزل من ٢٩٦١٫٦ مللي لـ١٫٠٧ مللي.
--
-- **بلا `begin;`/`commit;` عن قصد:** `create index concurrently` مابيتنفذش جوه معاملة (خطأ 25001).
-- والملف بيتنفذ لوحده، والـrollback بتاعه جنبه بنفس الرقم.
create index concurrently if not exists landing_orders_bundle_trgm on public.landing_orders using gin ((coalesce(bundle, '')) gin_trgm_ops);
