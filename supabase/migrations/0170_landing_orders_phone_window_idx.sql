-- 0170_landing_orders_phone_window_idx.sql
-- فهرس للفحص اللي هيمنع الأوردرات الوهمية: «كام أوردر بنفس الموبايل في نفس المتجر في آخر ساعة».
--
-- الفحص بيدور بـ: where workspace_id = ? and phone = ? and created_at >= now() - interval '1 hour'
-- الفهرس ده بيخليها range scan على كام صف بدل مسح الجدول.
--
-- اللي موجود دلوقتي: `landing_orders_workspace_idx` على (workspace_id, created_at DESC) — بيخدم
-- «أوردرات المتجر في فترة»، مش «نفس الموبايل». ومفيش أي فهرس على `phone` خالص.
--
-- الحجم: ٤٧ صف النهاردة · ~١٨,٢٥٠ بعد سنة بمعدل ٥٠ أوردر/يوم. الفهرس بيضيف كتابة واحدة لكل أوردر
-- (أرخص من مسح ١٨ ألف صف على كل طلب).
begin;

create index if not exists landing_orders_ws_phone_created_idx
  on public.landing_orders (workspace_id, phone, created_at desc);

commit;
