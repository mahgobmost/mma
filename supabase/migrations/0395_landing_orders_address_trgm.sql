-- بحث الأوردرات بالعنوان: `%…%` على عمود نصي بلا فهرس = مسح كامل لكل أوردر.
--
-- المقيس على الحي: البحث المباشر نزل من ٢٩٦١٫٦ مللي لـ١٫٠٧ مللي.
--
-- **بلا `begin;`/`commit;` عن قصد:** `create index concurrently` مابيتنفذش جوه معاملة (خطأ 25001).
-- والملف بيتنفذ لوحده، والـrollback بتاعه جنبه بنفس الرقم.
create index concurrently if not exists landing_orders_address_trgm on public.landing_orders using gin (address gin_trgm_ops);
