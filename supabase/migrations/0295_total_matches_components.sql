-- 0295_total_matches_components — إجمالي الأوردر لازم يساوي مكوناته بالظبط، مش أكبر منها بس.
--
-- Why: `0294` منع السالب ومنع إجمالي أقل من البضاعة، بس الحادثة نفسها (`unit_price=1` و`total=66`)
-- كانت هتعدّي منه: 66 + 0 >= 1 × 1. الشرط ده بيقفل الثغرة اللي الحادثة دخلت منها — أي كتابة جديدة
-- لازم يكون إجماليها = سعر الوحدة × الكمية + الشحن + رسوم التحصيل − الخصم.
--
-- NOT VALID عن قصد: صف قديم واحد (`3eb43f11` في qa.store.complete) إجماليه 290 ومكوناته 275 (رسوم
-- تحصيل 15 مااتخزنش). الـNOT VALID بيفرض الشرط على أي كتابة جديدة أو تعديل، وبيتجاهل الصف القديم
-- وقت التركيب. **نتيجة لازم تكون معروفة:** الصف القديم ده ماينفعش يتعدّل بعد كده (أي UPDATE عليه
-- بيعيد فحص الشرط)، فلو احتاج تعديل لازم تتصلح مكوناته الأول (fee = 15).
--
-- Rollback: supabase/migrations/0295_total_matches_components.rollback.sql

begin;

do $$
declare
  bad integer;
begin
  select count(*) into bad
    from public.landing_orders
   where total is not null
     and unit_price is not null
     and total <> unit_price*coalesce(quantity,1)+coalesce(shipping,0)+coalesce(fee,0)-coalesce(discount,0);
  raise notice 'order_total_mismatch_rows: % صف قديم مش مطابق (متجاهل بسبب NOT VALID)', bad;
  if bad > 5 then
    raise exception 'order_total_mismatch_rows: % صف مش مطابق — أكتر من المتوقع، راجع قبل التطبيق', bad;
  end if;
end $$;

alter table public.landing_orders
  add constraint landing_orders_total_matches_components
  check (
    total is null
    or unit_price is null
    or total = unit_price*coalesce(quantity,1)+coalesce(shipping,0)+coalesce(fee,0)-coalesce(discount,0)
  ) not valid;

commit;
