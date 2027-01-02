-- 0440: تنبيه المخزون بيتقرا من القاعدة، مش من عين الشاشة.
--
-- العيب: `low_stock_at` (حد التنبيه) و`stock` (الكمية) موجودين من زمان، بس مفيش مكان بيقارنهم. الشاشة
-- لو فلترت في المتصفح، العدّ المكتوب فوق القايمة يبقى «عدد المنتجات» مش «عدد اللي تحت الحد» — ورقم
-- غلط فوق فلتر صح أسوأ من مفيش فلتر.
--
-- العمود المحسوب ده بيخلي الفلتر والعدّ من نفس المصدر: القاعدة بتحسبه لكل صف، والاستعلام بيعدّ عليه.
-- الحالتين اللي مش تنبيه: منتج مش متتبَّع (`stock = null`) ومنتج بلا حد (`low_stock_at = null`).
alter table public.store_products
  add column if not exists low_stock boolean
  generated always as (
    stock is not null and low_stock_at is not null and stock <= low_stock_at
  ) stored;

comment on column public.store_products.low_stock is
  'تحت حد التنبيه: الكمية متتبَّعة، والحد متحدد، والكمية <= الحد. مش متتبَّع أو بلا حد = false.';

create index if not exists store_products_low_stock_idx
  on public.store_products (workspace_id)
  where low_stock;
