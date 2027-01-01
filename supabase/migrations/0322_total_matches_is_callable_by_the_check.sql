-- 0322 — القيد اللي بينادي دالة لازم ياخد صلاحية تنفيذها.
--
-- العيب المقيس: بعد 0313، أي تعديل على أوردر كان بيترفض لمالك المساحة بـ
--   `403 permission denied for function landing_order_total_matches`
-- السبب: `ALTER DEFAULT PRIVILEGES` على مخطط public للـpostgres بيدي الدوال الجديدة
-- `{postgres=X, service_role=X}` بس — يعني مفيش EXECUTE لـauthenticated ولا anon.
-- ودالة القيد (CHECK) بتتنفّذ بصلاحية اللي بيكتب، مش بصلاحية مالك الجدول.
-- فالنتيجة: إلغاء أوردر · تغيير حالة دفع · أرشفة جماعية · أي تحديث على landing_orders = مرفوض.
--
-- الدالة حساب بحت: `IMMUTABLE PARALLEL SAFE`، مابتقراش ولا جدول، فآمنة لأي دور.
grant execute on function public.landing_order_total_matches(numeric, numeric, integer, numeric, numeric, numeric)
  to authenticated, anon, service_role;
