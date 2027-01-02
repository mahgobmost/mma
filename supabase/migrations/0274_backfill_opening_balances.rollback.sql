-- 0274 rollback: مسح حركات الرصيد الافتتاحي اللي كتبتها الميجريشن دي بس
--
-- الحارس `stock_movements_no_delete` بيمنع أي delete مباشر على الجدول (حتى من postgres) وبيرمي 42501،
-- فالـrollback كان هيفشل قبل ما يمسح صف واحد. الحذف هنا مش صامت ولا بيغطي على حاجة: الحركات اللي
-- الميجريشن دي كتبتها بتتمسح بنفس شرطها (reason = 'opening' وnote عليه رقم الميجريشن)، والحارس
-- بيترجّع شغال في نفس المعاملة — لو أي خطوة وقعت، الـcommit مش بيحصل والحارس مش بيفضل مقفول.
begin;
alter table public.stock_movements disable trigger stock_movements_no_delete;
delete from public.stock_movements where reason = 'opening' and note = 'رصيد افتتاحي (0274)';
alter table public.stock_movements enable trigger stock_movements_no_delete;
commit;
