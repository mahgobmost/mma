-- rollback: الفهرسه دي قراية بس — إسقاطها بيرجّع خطة الاستعلام القديمة، ومفيش بيانات بتتغيّر.
-- وبلا معاملة: `drop index concurrently` مابيتنفذش جواها.
drop index concurrently if exists public.audit_log_entity_trgm;
