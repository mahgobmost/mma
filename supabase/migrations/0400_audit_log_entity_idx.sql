-- سجل التدقيق: عدّ صفوف الكيان (مش بحث نصي) — مقارنة بالظبط على `entity`.
--
-- المقيس على الحي: `count(*) where entity='landing_orders'` نزل من ٩٣٥٠٫٩ مللي لـ٩٥٫٨ مللي (فهرس
-- btree + تحليل). والقاعدة في الكود: أي عدّاد على `audit_log` يستخدم `entity = '<القيمة>'` بالظبط،
-- و`ilike '%…%'` ممنوع في العدّادات.
--
-- **بلا `begin;`/`commit;`** — زي باقي ملفات الفهارس.
create index concurrently if not exists audit_log_entity_idx on public.audit_log (entity);
