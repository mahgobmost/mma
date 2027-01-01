-- 0301: المشاهد مايقراش أوردر عميل.
--
-- صفحة `/orders/<id>` كانت بتقرا الصف بجلسة المستخدم، وسياسة القراية كانت بتسمح لأي عضو في المساحة —
-- فالمشاهد فتح أوردر وشاف اسم العميل ورقمه وعنوانه، والقايمة عنده فاضية (الـRPC بترجّع صفر صف). يعني
-- الباب مقفول والشباك مفتوح. في متجر دفع عند الاستلام، ده أغلى حاجة عند التاجر.
--
-- الشكل هنا هو الشكل الحيّ المقروء من `pg_policies`، والدالة بس اللي بتتغيّر:
--   landing_orders_read · SELECT · authenticated
--   qual قبل: workspace_id is not null and exists (select 1 from memberships m
--             where m.workspace_id = landing_orders.workspace_id and m.user_id = auth.uid()
--               and m.deleted_at is null)
--   qual بعد: is_workspace_editor(workspace_id)   ← مالك أو محرر
--
-- و`anon` عنده grant على SELECT وINSERT على مستوى الجدول، ميّت دلوقتي لأن مفيش policy ليه. أي policy
-- جديدة لـanon هتفتح القراية من غير أي grant إضافي، فبنشيل الـgrant نفسه معاها.
--
-- `track_order` مش متأثرة: `security definer`، بتتخطى RLS، وبتخدم عميل مش مسجل — التتبع للعميل زي ما هو.
-- و`orders_page` و`order_email` مش definer، فالمشاهد بيفقد `/orders` من الـAPI كمان — وده المقصود.
begin;

drop policy if exists landing_orders_read on public.landing_orders;
create policy landing_orders_read on public.landing_orders
  for select to authenticated
  using (public.is_workspace_editor(workspace_id));

revoke select, insert on public.landing_orders from anon;

commit;
