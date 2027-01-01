-- 0266 rollback: إرجاع القيم القديمة + رجوع القيود لـNOT VALID
-- تنبيه: القيود في Postgres مابتترجعش NOT VALID بأمر — الحل الوحيد drop + add not valid.
-- ونص الإشعار الأصلي (646 حرف) اترجّع من النسخة الاحتياطية pre_0266، مش من هنا.

begin;

update public.store_products set sale_price = 699.00 where id = '3a0720dd-ec1f-42eb-9c3f-fd206b08f180';
update public.store_products set sale_price = 699.00 where id = '79e30dd4-f09c-424b-a7e4-657b4e37ccf0';
update public.store_products set price = 699.00, sale_price = 899.00, displayed_price = 899.00
 where id = 'ad290621-6171-4460-b904-ceaf3bc20340';

alter table public.store_products drop constraint if exists store_products_sale_not_above_price;
alter table public.store_products add constraint store_products_sale_not_above_price
  check (sale_price is null or price is null or sale_price <= price) not valid;

alter table public.notifications drop constraint if exists notifications_body_len;
alter table public.notifications add constraint notifications_body_len check (char_length(body) <= 500) not valid;

alter table public.notifications drop constraint if exists notifications_title_len;
alter table public.notifications add constraint notifications_title_len check (char_length(title) <= 200) not valid;

alter table public.landing_orders drop constraint if exists landing_orders_status_check;
alter table public.landing_orders add constraint landing_orders_status_check
  check (status = any (array['new','confirmed','preparing','awaiting_shipment','shipped','delivered','cancelled','shipment_returned','return_requested','returning','returned'])) not valid;

commit;
