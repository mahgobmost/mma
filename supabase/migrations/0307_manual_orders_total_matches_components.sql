-- 0307 — الإجمالي لازم يطابق مكوّناته للأوردر اليدوي كمان
--
-- المشكلة: الأوردر اليدوي (/orders/new) مابيكتبش سطور في landing_order_items
-- ومابيبعتش product_id/variant_id. القيد المؤجّل بتاع 0304 بيدخل فرع "مفيش سطور"
-- ويرجع من غير ما يقيس حاجة، وقيد `landing_orders_total_matches_components`
-- (0295) بيتخطّاه تمامًا لما unit_price يكون null. النتيجة: أوردر يدوي بلا
-- سعر وحدة وبإجمالي مخالف بيعدّي.
--
-- الإصلاح: فرع تاني جوه نفس الـtrigger المؤجّل (مش trigger جديد):
--   channel='manual'  ⇒  total = unit_price × quantity + shipping + fee − discount
--   أي حاجة تانية     ⇒  نفس منطق 0304 بالحرف، صفر تغيير.
--
-- ليه البوابة على channel='manual' مش على "مفيش سطور" لوحدها:
--   الأوردر اللي جاي من السلة بيتكتب رأسه قبل سطوره في نفس الـtransaction.
--   لو الفحص اتنفّذ لحظتها (SET CONSTRAINTS ALL IMMEDIATE، أو أي كود يعمل كده
--   بعدين) "مفيش سطور" هتبقى صح لحظيًا وهترفض أوردر سلة سليم — جرّبتها على الحي:
--   أوردر سلة إجماليه 315 اترفض بـ65. channel='manual' مش بيتغيّر أبدًا،
--   فالبوابة دي مابتغلطش.
--
-- الـtrigger لسه AFTER INSERT فقط (tgtype=5): مفيش UPDATE بيتقفل على صف قديم.
-- shipping / fee / discount = null تتحسب صفر. quantity = null تتحسب 1.
-- total = null يخرج من الفحص زي الأول.
--
-- + VALIDATE للقيد اللي 0295 سابه NOT VALID: قِسنا 108 صف في نطاقه و**صفر**
--   صف مخالف (والصف الوحيد اللي 0295 استثناه، 3eb43f11، مكوّناته اتظبطت وبقت
--   290 = 250 + 50 + 15 − 25). التصديق بيخلّي القيد موثوق مش معلّق.
--
-- تجربة على الحي: 15 حالة جوه begin … rollback — التفاصيل في التقرير.

begin;

create or replace function public.landing_orders_total_matches_lines()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_sum numeric;
  v_n   integer;
  v_exp numeric;
begin
  if new.total is null then
    return new;
  end if;

  -- الأوردر اليدوي: مفيش سطور ومفيش منتج — المكوّنات على الأوردر نفسه.
  if new.channel = 'manual' then
    v_exp := coalesce(new.unit_price, 0) * coalesce(new.quantity, 1)
           + coalesce(new.shipping, 0) + coalesce(new.fee, 0) - coalesce(new.discount, 0);
    if new.total <> v_exp then
      raise exception 'order_total_not_components_manual: الإجمالي % مش مساوي سعر الوحدة % × الكمية % + شحن % + رسوم % − خصم % = %',
        new.total, coalesce(new.unit_price,0), coalesce(new.quantity,1),
        coalesce(new.shipping,0), coalesce(new.fee,0), coalesce(new.discount,0), v_exp
        using errcode = '23514';
    end if;
    return new;
  end if;

  -- من هنا: نفس منطق 0304 بالحرف.
  if new.unit_price is not null then
    return new;
  end if;

  select coalesce(sum(i.unit_price * i.qty), 0), count(*)
    into v_sum, v_n
    from public.landing_order_items i
   where i.order_id = new.id;

  if v_n = 0 then
    return new;
  end if;

  v_exp := v_sum + coalesce(new.shipping, 0) + coalesce(new.fee, 0) - coalesce(new.discount, 0);
  if new.total <> v_exp then
    raise exception 'order_total_not_components: الإجمالي % مش مساوي السطور % + شحن % + رسوم % − خصم % = %',
      new.total, v_sum, coalesce(new.shipping,0), coalesce(new.fee,0), coalesce(new.discount,0), v_exp
      using errcode = '23514';
  end if;
  return new;
end
$function$;

alter table public.landing_orders
  validate constraint landing_orders_total_matches_components;

commit;
