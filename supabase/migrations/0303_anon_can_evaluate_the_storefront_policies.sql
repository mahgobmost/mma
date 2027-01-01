-- 0303_anon_can_evaluate_the_storefront_policies
--
-- المشكلة: سياسة `store_reviews_anon_insert` وسياسة `store_carts_shopper_insert` مكتوبين لدور `anon`،
-- لكن التعبير بتاعهم بينده دوال `anon` مالوش صلاحية تنفيذ عليها:
--
--   ERROR: permission denied for function workspace_has_storefront
--
-- الـACL الحقيقي على الحي: `{postgres=X/postgres, service_role=X/postgres, authenticated=X/postgres}` —
-- `anon` مش موجود خالص. فأي `INSERT` من الزائر على `store_reviews` (أو على `store_carts` مباشرة)
-- بيفشل بـ42501 **قبل** ما يوصل لتقييم الشرط نفسه، والراوت بيترجمه لـ`review_write_failed` 500.
--
-- الدوال التلاتة `security definer` وبترجّع boolean بس — مفيش داتا بتتسرّب منها:
--   workspace_has_storefront(uuid)  → المتجر منشور ولا لأ
--   order_has_product(uuid,uuid,uuid) → الأوردر ده فيه المنتج ده ولا لأ
--   landing_page_belongs(uuid,uuid)   → الصفحة تخص المساحة دي ولا لأ
--
-- **مش بيمنح قراية**: صلاحية التنفيذ على دالة بترجّع boolean مش بتفتح صفوف. والـRLS على الجدولين
-- زي ما هي.
--
-- ملاحظة للباني: `INSERT … RETURNING` (اللي `supabase-js` بيبعته مع `.select()`) بيمرّر الصف على
-- سياسة الـSELECT كمان — و`store_reviews` مفيهاش سياسة SELECT لـ`anon`، فبيرجّع
-- «new row violates row-level security policy». الحل في الكود: `.insert()` من غير `.select()`.
--
-- Rollback: supabase/migrations/0303_anon_can_evaluate_the_storefront_policies.rollback.sql

begin;

grant execute on function public.workspace_has_storefront(uuid) to anon;
grant execute on function public.order_has_product(uuid, uuid, uuid) to anon;
grant execute on function public.landing_page_belongs(uuid, uuid) to anon;

commit;
