-- لون الخيار: الهيكس اللي التاجر بيكتبه لكل لون بيتباع، عشان صفحة المنتج ترسم الدائرة الحقيقية بدل
-- حبة نص. الخانة اختيارية: فاضية = مفيش لون مكتوب، والعرض بيرجع للحبة النصية. مفيش لون بيتستنتج من
-- اسم الخيار، والقيد بيرفض أي شكل غير #rrggbb بحروف صغيرة (التطبيق بيطبّع الهيكس قبل الكتابة).
alter table store_variants add column if not exists color text;

alter table store_variants drop constraint if exists store_variants_color_hex;
alter table store_variants add constraint store_variants_color_hex check (color is null or color ~ '^#[0-9a-f]{6}$');
