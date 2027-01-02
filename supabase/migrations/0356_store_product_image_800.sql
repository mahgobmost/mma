-- 0356 — نسخة ٨٠٠px لكل صورة منتج.
--
-- القياس: LCP على ٣٩٠ = ١٣٤٨ms (والبارد ٤٢٢٤ms) وصورة الهيرو هي السبب — المتجر بينزّل ١٦٠٠px على
-- شاشة ٣٩٠. الهيرو بيقرا `image_800_url` في `srcset` (شوف `lib/store/hero-image.ts`)، والعمود ده هو
-- اللي بيخلي النسخة المصغّرة موجودة أصلًا.
--
-- الإضافة nullable وبلا default: الصفوف القديمة بتفضل زي ما هي، والكود بيرجع للأصل لو العمود فاضي.
alter table public.store_products
  add column if not exists image_800_url text;
