-- امتداد البحث التقريبي (trigram) اللي الفهارس اللي بعده بتعتمد عليه.
--
-- بلا rollback: الامتداد مابيتشالش وهو مستخدم في فهارس — إسقاطه بيسقطهم معاه أو بيفشل.
-- وقاعدة التنفيذ: `create extension` جوه معاملة مسموح، لكن `create index concurrently` لأ — كل ملف
-- فهرسة بيتنفذ لوحده.
create extension if not exists pg_trgm;
