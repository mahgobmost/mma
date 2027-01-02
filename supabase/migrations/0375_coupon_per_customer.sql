-- 0370: حد استخدام الكوبون لكل عميل، في القاعدة مش في الراوت.
--
-- العيب: `coupons.max_uses` بيحدد العدد الكلي، ومفيش أي حد لكل عميل. عميل واحد (أو سكربت برقم واحد)
-- بيستهلك كل الكمية. والفحص مكانه الطبيعي هو القاعدة، لأن `order_place` مش المسار الوحيد اللي بيكتب
-- استهلاك — أي مسار خدمة أو نداء مباشر على `coupon_redemptions` بيعدّي.
--
-- الشكل: عمود `max_uses_per_customer` بقيمته الافتراضية `null` = **بلا حد**، فالكوبونات الموجودة
-- سلوكها مايتغيّرش بحرف. والفحص trigger قبل الإدراج، بيقارن بعدد استهلاكات نفس (الكوبون، الرقم).
--
-- الرقم بيتقارن بالشكل المُطبّع (`normalized_phone`) عشان ٠١٠… و+٢٠١٠… يبقوا نفس العميل.
begin;

alter table public.coupons
  add column if not exists max_uses_per_customer integer;

alter table public.coupons
  drop constraint if exists coupons_max_uses_per_customer_check;

alter table public.coupons
  add constraint coupons_max_uses_per_customer_check
  check (max_uses_per_customer is null or max_uses_per_customer > 0);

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
  select c.max_uses_per_customer into v_cap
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

commit;
