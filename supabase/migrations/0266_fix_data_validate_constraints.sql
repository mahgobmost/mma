-- 0266: تصليح البيانات المخالفة + validate للقيود الأربعة NOT VALID
-- ٣ صفوف store_products فيها sale_price > price:
--   • منتجين في مساحة mahgobmost (غير مفعّلين): السعر المعروض 649 = price → sale_price = null
--     (مفيش خصم حقيقي، والرقم اللي العميل بيشوفه مايتغيرش).
--   • منتج واحد في مساحة qa.store.complete (مفعّل): السعر المعروض 899 = sale_price →
--     نقلت 899 لـprice ومسحت sale_price. كده الرقم المعروض يفضل 899 بالحرف، والقيد يتحقق.
-- صف إشعار واحد body أطول من 500 (646 حرف) → بيتقص لـ500. النص الأصلي محفوظ في النسخة الاحتياطية.
-- بعد كده validate للقيود الأربعة (التلاتة اللي كان فيهم مخالفات + status_check اللي مخالفاته صفر).

begin;

update public.store_products
   set sale_price = null
 where id in ('3a0720dd-ec1f-42eb-9c3f-fd206b08f180',
              '79e30dd4-f09c-424b-a7e4-657b4e37ccf0');

update public.store_products
   set price = 899.00,
       sale_price = null,
       displayed_price = 899.00
 where id = 'ad290621-6171-4460-b904-ceaf3bc20340';

update public.notifications
   set body = left(body, 500)
 where body is not null and char_length(body) > 500;

alter table public.store_products validate constraint store_products_sale_not_above_price;
alter table public.notifications validate constraint notifications_body_len;
alter table public.notifications validate constraint notifications_title_len;
alter table public.landing_orders validate constraint landing_orders_status_check;

commit;
