-- رجوع ميجريشن البحث العربي (arabic_search_fts) — بلا transaction: اللي بيشغّله بيلفّه.
--
-- الفهرسين بيتشالوا الأول: دالة مستخدمة في فهرس مابيتشالش الفهرس لوحده.
drop index if exists public.store_products_search_ar_idx;
drop index if exists public.landing_orders_search_ar_idx;

drop function if exists public.store_search_products(uuid, text, integer);
drop function if exists public.store_search_orders(uuid, text, integer);
drop function if exists public.store_search_customers(uuid, text, integer);
drop function if exists public.store_search_query(text);
drop function if exists public.order_search_vector(text, text, bigint, text);
drop function if exists public.phone_national(text);
drop function if exists public.product_search_vector(text, text);
drop function if exists public.arabic_norm(text);
