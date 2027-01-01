-- 0264: فهرس على store_upsells.upsell_id (كان الـFK الوحيد من غير فهرس)
-- الفهرس الفريد الحالي (product_id, upsell_id, place) مش بيفيد البحث بـupsell_id لوحده.

begin;

create index if not exists store_upsells_upsell_idx on public.store_upsells (upsell_id);

commit;
