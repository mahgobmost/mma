-- 0278: قيد على store_products.currency + الافتراضي EGP
-- العيب: العمود حر بلا CHECK، فأي استيراد أو تعديل يدوي يقدر يدخّل عملة تانية في نفس المساحة
--   وتختلط في sales_report من غير تحذير.
-- الحالة الحالية: 65 صف كلهم EGP · صفر صف خارج القايمة · صفر صف null.

begin;

update public.store_products set currency = 'EGP' where currency is null;

alter table public.store_products alter column currency set default 'EGP';

alter table public.store_products drop constraint if exists store_products_currency_check;
alter table public.store_products add constraint store_products_currency_check
  check (currency is not null and currency = any (array['EGP','SAR','AED','USD','KWD','QAR','BHD','OMR','JOD']));

commit;
