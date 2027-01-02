-- DESTRUCTIVE: بيشيل جداول webhook_endpoints/webhook_secrets/webhook_deliveries وكل صفوفها.
-- رجوع ميجريشن تسليم الـwebhooks — بلا transaction: اللي بيشغّله بيلفّه.
--
-- الترتيب: التريجر الأول (بيستدعي الدالة)، وبعده الدوال، وبعدهم الجداول (الأسرار والتسليمات
-- بيمشوا مع الـendpoints بـcascade، بس بنسمّيهم صريح عشان الرجوع يبان في اللوج).
drop trigger if exists landing_orders_webhook on public.landing_orders;

drop function if exists public.webhook_enqueue_order();
drop function if exists public.webhook_record(uuid, boolean, integer, text);
drop function if exists public.webhook_claim(integer);
drop function if exists public.webhook_secret(uuid);
drop function if exists public.webhook_test_ping(uuid);
drop function if exists public.webhook_delete_endpoint(uuid);
drop function if exists public.webhook_set_active(uuid, boolean);
drop function if exists public.webhook_rotate_secret(uuid);
drop function if exists public.webhook_create_endpoint(uuid, text, text[]);
drop function if exists public.webhook_key();

drop table if exists public.webhook_deliveries;
drop table if exists public.webhook_secrets;
drop table if exists public.webhook_endpoints;
