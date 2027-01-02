-- 0390: حد الكوبون لكل عميل بيقرا الإعداد اللي التاجر بيظبطه فعلاً.
--
-- **العيب المقيس على الحي:** `0379` اتطبق هناك بنسخة بتضيف عمود تاني (`max_uses_per_customer`) والحارس
-- بيقرا الجديد. والعمود الجديد `null` على كل كوبون موجود، وشاشة الكوبونات بتكتب `per_customer` (العمود
-- اللي من `0092`). يعني **الحد لكل عميل مش بيتفرض على الحي خالص**: التاجر بيظبط رقم، والقاعدة بتقرا
-- عمود تاني فاضي، فكل عميل بيستخدم الكود زي ما يحب.
--
-- قياس الوكيل اللي قال «١ عدّى و١ اترفض» صح — بس كان بيكتب `max_uses_per_customer` في الاختبار بنفسه،
-- فقاس القفل مش الإعداد. الفرق بين «الحارس شغال» و«الحارس بيحرس الحاجة الصح» هو اللي الملف ده بيقفله.
--
-- اللي بيعمله:
--   ١) ينقل أي قيمة اتكتبت في العمود الجديد لـ`per_customer` (قبل ما يتشال، مفيش إعداد بيضيع).
--   ٢) يشيل العمود الجديد وقيده — عمود واحد للحد، واسمه اللي كل قارئ بيقراه.
--   ٣) يعيد تعريف الحارس على `per_customer` بنفس القفل الاستشاري (القفل صح ومقيس، مايتغيّرش).
--   ٤) يعرّف `coupon_per_customer_uses(coupon, phone)` — الرقم اللي الراوتس بتقراه قبل الإدراج، من نفس
--      التعريف (الرقم المطبّع) بدل ما كل راوت يعدّ بطريقته.
begin;

-- ١) القيمة اللي اتكتبت في العمود الجديد بتفضل: التاجر اللي ظبط حد هناك مش هيتصفر.
update public.coupons
   set per_customer = max_uses_per_customer
 where max_uses_per_customer is not null
   and per_customer is null;

-- ٢) عمود واحد بس.
alter table public.coupons drop constraint if exists coupons_max_uses_per_customer_check;
alter table public.coupons drop column if exists max_uses_per_customer;

-- ٣) الحارس على الإعداد اللي بيتظبط من الشاشة.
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

-- ٤) العدّ نفسه كدالة، عشان الراوتس تقرا نفس الرقم قبل الإدراج.
create or replace function public.coupon_per_customer_uses(p_coupon uuid, p_phone text)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case
           when public.normalized_phone(coalesce(p_phone, '')) = '' then 0
           else (
             select count(*)::integer
               from public.coupon_redemptions r
               join public.landing_orders o on o.id = r.order_id
              where r.coupon_id = p_coupon
                and public.normalized_phone(o.phone) = public.normalized_phone(coalesce(p_phone, ''))
           )
         end;
$function$;

revoke all on function public.coupon_per_customer_uses(uuid, text) from public, anon;
grant execute on function public.coupon_per_customer_uses(uuid, text) to authenticated, service_role;

commit;
