-- 0342 — إعدادات شحن المتجر مش قراية عامة.
--
-- **اتطبّق على الحي كـ`0343_revoke_anon_store_settings` (ليدجر ١٢١).** المحتوى متطابق: التلات دوال
-- نفسها، والـ`revoke` من `public` و`anon` الاتنين. الملف ده سجل الريبو للتغيير اللي اتطبّق — **متطبّقوش
-- تاني أعمى**: لو الليدجر بيقول ٠٣٤٣ اتطبقت، ده نفسها.
--
-- القياس (بـ`set local role anon`، نفس اللي PostgREST بيعمله) قبل الإصلاح:
--   anon → store_shipping_rates('c34adf6d…') = ٢٧ صف
--   anon → store_shipping_rules('c34adf6d…') = ١ صف
--   anon → store_rules('c34adf6d…')          = صف
-- أي حد معاه uuid مساحة بيقرا إعدادات شحنها من غير حساب. الدوال دي بتتنادى من السيرفر بس
-- (`app/api/store/shipping/route.ts` و`lib/orders/shipping.ts`) — مفيش ملف client بيناديها.
--
-- **`from public` مش `from anon` بس:** دوال Postgres بتتولد بـEXECUTE لـPUBLIC، و`anon` بيورثها من
-- هناك. الـrevoke من `anon` لوحده بيسيب الباب مفتوح.
--
-- **`workspace_has_storefront` مسيبة زي ما هي عن قصد:** سياسات السلة والتقييمات للزوار بتستخدمها،
-- وسحبها من `anon` بيقفل المتجر العام نفسه. المكسب منها صفر (بترجّع boolean) والخسارة متجر واقف.
begin;

revoke execute on function public.store_rules(uuid) from public;
revoke execute on function public.store_shipping_rules(uuid) from public;
revoke execute on function public.store_shipping_rates(uuid) from public;

revoke execute on function public.store_rules(uuid) from anon;
revoke execute on function public.store_shipping_rules(uuid) from anon;
revoke execute on function public.store_shipping_rates(uuid) from anon;

-- المسجّل دخول بيفضل شغال: إعدادات الشحن في الشاشة بتتنادى من جلسة التاجر.
grant execute on function public.store_rules(uuid) to authenticated, service_role;
grant execute on function public.store_shipping_rules(uuid) to authenticated, service_role;
grant execute on function public.store_shipping_rates(uuid) to authenticated, service_role;

commit;
