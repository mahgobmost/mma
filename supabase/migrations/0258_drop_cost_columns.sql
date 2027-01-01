-- 0258: مسح store_products.cost و store_variants.cost
-- قرار صاحب المنتج: الكود بقى بيقرا product_costs (اتأكد على الحي: /reports/inventory قال 4 قطع · 308
--   بعد ما product_costs.cost = 77، و/ products/options قرا 77، وتعديل التكلفة من الواجهة بيكتب في product_costs).
-- اللي بيتشال:
--   • store_products.cost — قيمته موجودة في product_costs (100.00 ×2 منتج) ✔
--   • store_variants.cost — قيمته (30.00) كانت قيمة اختبار، والقيمة الحقيقية في product_costs (77.00) ✔
--   • 3 قيود CHECK على العمودين (بيتشالوا مع العمود تلقائيًا)
-- مفيش دالة ولا سياسة ولا view بتذكرهم (اتأكد بالفحص: 0 / 0 / 0).

begin;

alter table public.store_products drop column if exists cost;
alter table public.store_variants drop column if exists cost;

commit;
