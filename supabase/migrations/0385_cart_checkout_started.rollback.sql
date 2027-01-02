-- رجوع ميجريشن «بداية الدفع على السلة».
--
-- الترتيب: الدالة الأول، وبعدها العمود. حذف العمود بيمسح متى بدأت كل سلة موجودة تدفع — وده مش رقم
-- بيتحسب تاني من أي مصدر (الصف مش بيحتفظ بتاريخ الخطوات)، فخد نسخة قبل ما تشغّله لو الأرقام مطلوبة.
drop function if exists public.cart_checkout_started(text, uuid, uuid);

alter table public.store_carts
  drop column if exists checkout_started_at;
