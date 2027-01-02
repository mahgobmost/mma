-- رجوع 0440: العمود المحسوب والفهرس. مفيش بيانات بتضيع — العمود بيتحسب من عمودين موجودين أصلًا.
drop index if exists public.store_products_low_stock_idx;
alter table public.store_products drop column if exists low_stock;
