-- قايمة الأوردرات بتتقرا صفحة صفحة بالمفتاح: (created_at, id) بترتيب تنازلي، جوه مساحة واحدة.
-- من غير الفهرس ده، كل صفحة بتعمل مسح كامل وترتيب في الذاكرة، والصفحة التانية بتغلى مع كل أوردر.
-- الأعمدة من الشكل الحقيقي: `landing_orders` فيها `workspace_id` (0061) و`created_at` و`id` (0042)،
-- ومفيش `deleted_at` عليها أصلًا — فمفيش شرط جزئي هنا.
--
-- `id` جوه الفهرس مش زيادة: `created_at` مش فريد، والمفتاح محتاج عمود كسر تعادل وإلا صفحة بتتكرر
-- والتانية بتضيع.
create index if not exists landing_orders_cursor_idx
  on public.landing_orders (workspace_id, created_at desc, id desc);
