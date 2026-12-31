-- 0183_store_products_deleted_at.sql
-- منتج اتضاف بالغلط أو منتج تجريبي مالوش أي طريقة يتشال: «إخفاء» (active = false) بيسيبه في الكتالوج
-- وفي التقارير، ومسح الصف بيمسح معاه خياراته وتقييمات العملاء وسطور أوامر الشراء (كلهم on delete cascade)
-- — يعني بيفصل تاريخ المتجر. العمود ده بيخلي المسح علامة، والقراءات بتفلتر عليها.
alter table public.store_products add column if not exists deleted_at timestamptz;

-- The catalogue a merchant and a storefront read: the live rows only.
create index if not exists store_products_live_idx on public.store_products (workspace_id) where deleted_at is null;
