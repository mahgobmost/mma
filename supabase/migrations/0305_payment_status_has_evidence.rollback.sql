-- rollback 0305: يشيل القيدين. **مابيرجّعش تصحيح البيانات** — الوقت اللي اتسجل حقيقة مسجلة،
-- والحالة اللي اتصححت بتعكس مبلغ محصّل متسجل أصلًا. لو محتاج ترجّعهم، ده قرار منفصل.
begin;

alter table public.landing_orders drop constraint if exists landing_orders_paid_has_evidence;
alter table public.landing_orders drop constraint if exists landing_orders_unpaid_has_no_collection;

commit;
