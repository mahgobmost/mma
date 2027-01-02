-- بحث الأوردرات باسم العميل: نفس المسح الكامل.
--
-- المقيس على الحي: البحث المباشر نزل من ٢٩٦١٫٦ مللي لـ١٫٠٧ مللي.
--
-- **بلا `begin;`/`commit;` عن قصد:** `create index concurrently` مابيتنفذش جوه معاملة (خطأ 25001).
-- والملف بيتنفذ لوحده، والـrollback بتاعه جنبه بنفس الرقم.
create index concurrently if not exists landing_orders_name_trgm on public.landing_orders using gin (name gin_trgm_ops);
