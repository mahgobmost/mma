-- 0294_money_is_never_negative — عمود الفلوس بيرفض السالب في القاعدة نفسها، مش في الراوت.
--
-- Why: على `/orders/<id>/edit` اتكتب `-1` في سعر الوحدة، والصفحة قالت «اتحفظت التعديلات»، والقاعدة
-- بقت `unit_price=1` و`total=66` بدل ٣٤٩ و٤١٤. الراوت اللي بيعيد حساب المبلغ بيرفض ≤ ٠، والشاشة كمان —
-- يعني الكتابة جت من مسار تالت. **الراوت بيحمي الراوت، والقاعدة بتحمي كل حاجة.**
--
-- Rollback: supabase/migrations/0294_money_is_never_negative.rollback.sql

begin;

-- `NOT VALID` مش مستخدمة: الجداول دي فيها صفوف قديمة، والشرط بيتحقق على الجديد بس لو مااتعملهوش validate.
-- بنتحقق الأول: لو فيه صف قديم سالب، المايغريشن بتفشل وتقول — مش بتعدّي وتصلّح من دماغها.
do $$
declare
  bad integer;
begin
  select count(*) into bad from public.landing_orders
   where (unit_price is not null and unit_price < 0)
      or (total is not null and total < 0)
      or (shipping is not null and shipping < 0)
      or (discount is not null and discount < 0);
  if bad > 0 then
    raise exception 'money_negative_rows: % صف في landing_orders فيه مبلغ سالب — صلّحهم الأول', bad;
  end if;
end $$;

alter table public.landing_orders
  add constraint landing_orders_unit_price_not_negative check (unit_price is null or unit_price >= 0),
  add constraint landing_orders_total_not_negative check (total is null or total >= 0),
  add constraint landing_orders_shipping_not_negative check (shipping is null or shipping >= 0),
  add constraint landing_orders_discount_not_negative check (discount is null or discount >= 0);

commit;
