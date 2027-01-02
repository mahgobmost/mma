-- سجل التدقيق: البحث بالكيان (نص) كان بيمشي على الجدول كله.
--
-- المقيس على الحي: البحث المباشر نزل من ٢٩٦١٫٦ مللي لـ١٫٠٧ مللي.
--
-- **بلا `begin;`/`commit;` عن قصد:** `create index concurrently` مابيتنفذش جوه معاملة (خطأ 25001).
-- والملف بيتنفذ لوحده، والـrollback بتاعه جنبه بنفس الرقم.
create index concurrently if not exists audit_log_entity_trgm on public.audit_log using gin (entity gin_trgm_ops);
