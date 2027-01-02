-- حد استخدام الكوبون لكل عميل، في القاعدة مش في الراوت.
--
-- العيب: `coupons.max_uses` بيحدد العدد الكلي، ومفيش أي حد لكل عميل. عميل واحد (أو سكربت برقم واحد)
-- بيستهلك كل الكمية. والفحص مكانه الطبيعي هو القاعدة، لأن `order_place` مش المسار الوحيد اللي بيكتب
-- استهلاك — أي مسار خدمة أو نداء مباشر على `coupon_redemptions` بيعدّي.
--
-- **اسم العمود:** `per_customer` موجود من `0092`، وكل قارئ في التطبيق بيقراه — اللاندنج (`app/api/landing/order`)،
-- المتجر (`app/api/store/order`)، السلة (`app/api/store/cart-order`)، شاشة الكوبونات، و`lib/store/coupons.ts`.
-- النسخة الأولى من الملف ده كانت بتضيف عمود تاني (`max_uses_per_customer`) والحارس يقرا الجديد — يعني
-- الحد اللي التاجر بيظبطه مش هو اللي القاعدة بتفرضه. اتشال: عمود واحد، بنفس الاسم، ومفيش عمود جديد هنا.
--
-- **القفل:** العدّ ثم الإدراج في نفس المعاملة، لكن العدّ لوحده مش بيمنع طلبين متزامنين لنفس (كوبون، رقم):
-- الاتنين بيقروا `v_used = v_cap - 1` وبيدخلوا الاتنين. القفل الاستشاري على مستوى المعاملة بيسلسل
-- الاتنين على نفس المفتاح (كوبون + رقم مطبّع)، فالتاني بيعدّ بعد الأول ما خلّص.
--
-- الرقم بيتقارن بالشكل المُطبّع (`normalized_phone`) عشان ٠١٠… و+٢٠١٠… يبقوا نفس العميل.
begin;

create or replace function public.coupon_per_customer_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_cap   integer;
  v_phone text;
  v_used  integer;
begin
  select c.per_customer into v_cap
    from public.coupons c
   where c.id = new.coupon_id;

  if v_cap is null then
    return new;
  end if;

  select public.normalized_phone(o.phone) into v_phone
    from public.landing_orders o
   where o.id = new.order_id;

  if v_phone is null or v_phone = '' then
    return new;
  end if;

  -- القفل قبل العدّ: العدّ لوحده بيسمح لطلبين متزامنين يعدّوا الحد.
  perform pg_advisory_xact_lock(hashtextextended(new.coupon_id::text || ':' || v_phone, 0));

  select count(*) into v_used
    from public.coupon_redemptions r
    join public.landing_orders o on o.id = r.order_id
   where r.coupon_id = new.coupon_id
     and public.normalized_phone(o.phone) = v_phone;

  if v_used >= v_cap then
    raise exception 'coupon_used_by_customer: الكوبون % اتستخدم قبل كده على الرقم ده % مرة',
      new.coupon_id, v_used using errcode = 'P0001';
  end if;

  return new;
end;
$function$;

drop trigger if exists coupon_per_customer_guard on public.coupon_redemptions;

create trigger coupon_per_customer_guard
  before insert on public.coupon_redemptions
  for each row execute function public.coupon_per_customer_guard();

-- العدّ نفسه كدالة اتنقل لـ`0390` — الحي اتطبق بنسخة وكيل القاعدة اللي مافيهاش الدالة دي،
-- و`0390` هي اللي بتوحّد الحي مع الريبو. تعريفها هنا كمان كان بيخلّي حارس تعديل الدوال يشوف
-- «إعادة تعريف» لدالة لسه مااتعرّفتش على الحي.

commit;
