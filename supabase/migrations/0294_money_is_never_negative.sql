-- 0294_money_is_never_negative — عمود الفلوس بيرفض السالب في القاعدة نفسها، مش في الراوت.
--
-- Why: على `/orders/<id>/edit` اتكتب `-1` في سعر الوحدة، والصفحة قالت «اتحفظت التعديلات»، والقاعدة
-- بقت `unit_price=1` و`total=66` بدل ٣٤٩ و٤١٤. السبب اتلقى في `audit_log`: نفس المستخدم كتب `-1`،
-- والحقل في الشاشة كان بيمسح أي حرف مش رقم (`replace(/[^0-9.]/g, "")`) فالشرطة اتشالت قبل الحفظ،
-- والـ`1` عدّى كل الشروط. يعني التحويل الصامت في الشاشة هو العيب، والشرط ده **شبكة تحته**: الراوت
-- بيحمي الراوت، والقاعدة بتحمي كل حاجة — كل جدول، وكل مسار، وأي كود يتكتب بعد النهاردة.
--
-- والشرط التاني مش عن الإشارة، عن الحساب: إجمالي أقل من (سعر الوحدة × الكمية − الخصم) يعني أوردر
-- بيبيع بضاعة بأكتر من فلوسه. متباين (`>=`) مش مساواة، لأن رسوم التحصيل بتتقرا من الفرق ومش عمود.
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

-- الإجمالي أقل من البضاعة ناقص الخصم: صف موجود بالفعل، والمتباين بيعدّي بفارق بسيط (رسوم التحصيل)،
-- فبنعدّ الصفوف اللي بتكسر المتباين بس، والعدد بيطلع في الرسالة لو المايغريشن وقفت.
do $$
declare
  bad integer;
begin
  select count(*) into bad from public.landing_orders
   where total is not null
     and unit_price is not null
     and total + coalesce(discount, 0) < unit_price * coalesce(quantity, 1);
  if bad > 0 then
    raise exception 'order_total_below_goods: % صف إجماليه أقل من (سعر الوحدة × الكمية − الخصم) — صلّحهم الأول', bad;
  end if;
end $$;

alter table public.landing_orders
  add constraint landing_orders_unit_price_not_negative check (unit_price is null or unit_price >= 0),
  add constraint landing_orders_total_not_negative check (total is null or total >= 0),
  add constraint landing_orders_shipping_not_negative check (shipping is null or shipping >= 0),
  add constraint landing_orders_discount_not_negative check (discount is null or discount >= 0),
  -- الإجمالي بيغطي البضاعة ناقص الخصم. مساواة مش مطلوبة: الشحن ورسوم التحصيل فوقهم، والصفوف القديمة
  -- فيها فروق صغيرة. اللي بيتمنع هو إجمالي أقل من البضاعة نفسها.
  add constraint landing_orders_total_covers_goods
    check (
      total is null
      or unit_price is null
      or total + coalesce(discount, 0) >= unit_price * coalesce(quantity, 1)
    );

commit;
