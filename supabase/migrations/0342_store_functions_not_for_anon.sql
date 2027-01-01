-- 0342 — أربع دوال بتاخد `workspace uuid` مالهاش لازمة لزائر مش مسجّل.
--
-- القياس (بـ`set local role anon`، نفس اللي PostgREST بيعمله):
--   anon → store_shipping_rates('c34adf6d…')  = ٢٧ صف أسعار شحن
--   anon → store_shipping_rules('c34adf6d…')  = ١ صف
--   anon → workspace_has_storefront('c34adf6d…') = true
--   anon → store_rules('c34adf6d…')           = صف
-- أي حد معاه uuid مساحة بيقرا إعدادات شحنها من غير حساب. الدوال دي بتتنادوا من السيرفر بس
-- (`app/api/store/shipping/route.ts` و`lib/orders/shipping.ts`)، ومفيش ملف client بيناديهم.
--
-- **`from public` مش `from anon`:** الدوال في Postgres بتتولد بـEXECUTE لـPUBLIC، و`anon` بيورثها من
-- هناك. الـrevoke من `anon` لوحده بيسيب الباب مفتوح.
begin;

revoke execute on function public.store_rules(uuid) from public;
revoke execute on function public.store_shipping_rules(uuid) from public;
revoke execute on function public.store_shipping_rates(uuid) from public;
revoke execute on function public.workspace_has_storefront(uuid) from public;

revoke execute on function public.store_rules(uuid) from anon;
revoke execute on function public.store_shipping_rules(uuid) from anon;
revoke execute on function public.store_shipping_rates(uuid) from anon;
revoke execute on function public.workspace_has_storefront(uuid) from anon;

-- المسجّل دخول بيفضل شغال: إعدادات الشحن في الشاشة بتتنادى من جلسة التاجر.
grant execute on function public.store_rules(uuid) to authenticated, service_role;
grant execute on function public.store_shipping_rules(uuid) to authenticated, service_role;
grant execute on function public.store_shipping_rates(uuid) to authenticated, service_role;
grant execute on function public.workspace_has_storefront(uuid) to authenticated, service_role;

commit;
