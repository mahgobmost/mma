-- rollback لـ`0411`: بيشيل التريجر والدالة. الصفوف اللي اتسجلت في `audit_log` بتفضل — السجل append-only،
-- ومسح سطور سجل عشان «نرجّع» تغيير في الكود بيخلّي السجل يكذب.
begin;

drop trigger if exists purchase_order_audit on public.purchase_orders;
drop function if exists public.purchase_order_audit();

commit;
