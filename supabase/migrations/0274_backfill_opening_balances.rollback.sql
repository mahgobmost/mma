-- 0274 rollback: مسح حركات الرصيد الافتتاحي اللي كتبتها الميجريشن دي بس
begin;
delete from public.stock_movements where reason = 'opening' and note = 'رصيد افتتاحي (0274)';
commit;
