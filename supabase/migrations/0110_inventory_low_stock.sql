-- شاشة المخزون: العمودين اللي الشاشة بتقراهم ومالهمش ميجريشن.
--
-- `/inventory` بتقرا `store_products.stock` و`store_products.low_stock_at`، والاتنين مش موجودين في أي ملف
-- ميجريشن في الريبو — على القاعدة اللي فيها الكائنات اتعملوا بالإيد الشاشة بترجع «مقدرناش نقرا المخزون».
-- الملف ده بيسد الفرق، وآمن لإعادة التشغيل.
--
-- `null` في `stock` معناه «مش بنعدّ المنتج ده»، و`null` في `low_stock_at` معناه «مفيش تنبيه» — الاتنين مش صفر.
begin;

alter table store_products add column if not exists stock integer check (stock is null or stock >= 0);
alter table store_products add column if not exists low_stock_at integer check (low_stock_at is null or low_stock_at >= 0);

comment on column store_products.stock is 'الكمية المتاحة لما المنتج مالوش خيارات. null = مش متتبَّع، مش صفر.';
comment on column store_products.low_stock_at is 'لما الكمية توصل للرقم ده المنتج بيتعلّم «قرّب يخلص». null = مفيش تنبيه.';

-- 0103 (DDL catch-up) عملت `variant_id not null`، لكن المنتج اللي مالوش خيارات بيتحرك على مستوى المنتج،
-- و`purchase_order_receive` بتكتب حركة بـ`variant_id = null` للسطور دي — فكان أي أمر شراء بمنتج من غير خيار
-- بيفشل عند الاستلام. الحركة لازم تقدر تتسجل على المنتج نفسه.
alter table stock_movements alter column variant_id drop not null;

-- `payment_method` is read by the order screens (a cash-on-delivery order is not «في انتظار الدفع») and
-- by the COD link, but no migration ever created it — so every screen that named it failed whole. A
-- column the code reads and the schema does not have is a shop with no data, not a missing feature.
alter table landing_orders add column if not exists payment_method text;

-- Receiving a purchase order for a product without options writes a movement with no variant. The
-- column was `not null`, so that receive failed and the pieces never reached the shelf.
alter table stock_movements alter column variant_id drop not null;

commit;
