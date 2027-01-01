-- 0318: الخيار لازم يكون له سعر.
-- المشكلة: خيار بسعر null بيخلي الأوردر يفشل عند العميل (order_place بيرفض السطر)،
-- فالبيعة بتتخسر برسالة تقنية. الحل: نعبّي سعر الخيار من سعر المنتج، وبعدها نمنع null.
-- الجرد وقت الكتابة: 6 خيارات في كل المساحات، 2 بس سعرهم null (نفس المنتج)،
-- و3 خيارات سعرهم مختلف عن المنتج عن قصد (899/199/520 مقابل 699/133/460) — دول مش بنلمسهم.

-- 1) تعبئة الصفوف اللي سعرها null من سعر المنتج
update public.store_variants v
   set price = p.price
  from public.store_products p
 where p.id = v.product_id
   and v.price is null
   and p.price is not null;

-- 2) منع الرجوع للحالة دي
alter table public.store_variants
  alter column price set not null;
