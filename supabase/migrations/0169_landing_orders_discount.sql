-- 0169_landing_orders_discount.sql
-- الخصم بقى مخزّن كرقم بدل ما يكون جوّه نص `bundle`.
--
-- المشكلة: `landing_orders` مفيهاش `discount` ولا `coupon_code`. الخصم موجود في الإجمالي وفي نص
-- `bundle` بس (`"Night Cream 50 ml × 1 · كود QAFLOW10 (-45)"`)، فأي تقرير عن الخصومات لازم يقرا نص.
--
-- الملء (backfill) اتعمل **يدويًا** لـ٣ صفوف، قيمها من النص ومراجعة حسابيًا، مش بـparser:
--   #6  SAVE10     −70    (698 − 70 = 628 · +50 شحن = 678 = total)
--   #26 QASWEEP50  −225   (450 − 225 = 225 · +75 شحن = 300 = total)
--   #64 QAFLOW10   −45    (450 − 45 = 405 · +50 شحن = 455 = total)
--
-- الأعمدة بتتضاف بقيمة 0، فالـ45 صف الباقية بتقرا «مفيش خصم» بدل NULL.
begin;

alter table public.landing_orders add column if not exists discount numeric(12,2) not null default 0;
alter table public.landing_orders add column if not exists coupon_code text;

-- الملء: بالـid بالظبط، والقيمة مكتوبة بإيد، مش مستخرجة بـregex.
update public.landing_orders set discount = 70,  coupon_code = 'SAVE10'
 where id = 'bb297867-c36d-4d55-a917-3914c6183711' and order_no = 6;
update public.landing_orders set discount = 225, coupon_code = 'QASWEEP50'
 where id = '5eed0cfc-d505-452c-8a49-ea62f4e3bc23' and order_no = 26;
update public.landing_orders set discount = 45,  coupon_code = 'QAFLOW10'
 where id = '79d557be-bd05-40f0-87e3-f12fa5bad618' and order_no = 64;

-- تحقّق ذاتي: لازم يكونوا ٣ بالظبط. لو الصفوف اتغيّرت قبل التنفيذ، الميجريشن بيقف بدل ما يعدّي بصمت.
do $$
declare n int;
begin
  select count(*) into n from public.landing_orders where coupon_code is not null;
  if n <> 3 then
    raise exception 'backfill matched % rows, expected 3 — وقف قبل ما يعدّي', n;
  end if;
end $$;

-- القيد المنطقي: مفيش خصم سالب، ومفيش خصم أكبر من الإجمالي.
-- `total` ممكن يكون NULL، و`discount <= NULL` بتساوي NULL فبتعدّي — مقصودة.
alter table public.landing_orders drop constraint if exists landing_orders_discount_nonneg;
alter table public.landing_orders add constraint landing_orders_discount_nonneg
  check (discount >= 0);

alter table public.landing_orders drop constraint if exists landing_orders_discount_le_total;
alter table public.landing_orders add constraint landing_orders_discount_le_total
  check (discount <= total);

commit;
