-- 0304_order_invariants_in_the_database
--
-- الهدف: الثوابت اللي كانت مكتوبة في الكود بس تبقى في القاعدة، فأي كاتب — الراوت، PostgREST، أو
-- سكربت — يترفض لو كسرها.
--
-- اللي اتشاف على الحي قبل الكتابة:
--   • `landing_orders_total_matches_components` موجود من 0295 وبيمنع عدم التطابق — **بس لما
--     `unit_price` و`total` يكونوا مش null**. ١٢ أوردر عندهم `unit_price` null (مسار السلة) ومش
--     مشمولين بأي فحص.
--   • سعر المنتج بيتحقق في `order_place` لمسار الزائر بس. ٦٠ أوردر متجر بمنتج، منهم ٢ سعرهم الحالي
--     مختلف عن سعر الكتالوج (المنتج اتغيّر سعره بعد الأوردر) — فالحارس الجديد **BEFORE INSERT بس**،
--     عشان مايقفلش صفوف قديمة على أي تحديث حالة.
--   • انتقالات الحالة موجودة (`guard_order_status_transition`) — مفيش حاجة تتضاف.
--   • الأعمدة الإدارية: الزائر مالوش `INSERT` على الجدول خالص بعد 0301، و`order_place` بتشيلها لغير المميز.
--
-- Rollback: supabase/migrations/0304_order_invariants_in_the_database.rollback.sql

begin;

-- (١) سعر المتجر من الكتالوج — عند الإدخال بس.
create or replace function public.landing_orders_price_from_catalog()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_shown numeric;
begin
  if coalesce(new.channel, '') <> 'store' or new.unit_price is null then
    return new;
  end if;

  if new.variant_id is not null then
    select sv.price into v_shown
      from public.store_variants sv
     where sv.id = new.variant_id and sv.workspace_id = new.workspace_id;
    if v_shown is null then
      raise exception 'order_price_not_catalog: variant % مش موجود في المساحة', new.variant_id
        using errcode = '23514';
    end if;
    if new.unit_price <> v_shown then
      raise exception 'order_price_not_catalog: سعر الخيار % مش % (المتوقع %)', new.variant_id, new.unit_price, v_shown
        using errcode = '23514';
    end if;
    return new;
  end if;

  if new.product_id is not null then
    select coalesce(least(coalesce(sp.displayed_price, sp.sale_price), sp.price),
                    coalesce(sp.displayed_price, sp.sale_price), sp.price)
      into v_shown
      from public.store_products sp
     where sp.id = new.product_id and sp.workspace_id = new.workspace_id and sp.deleted_at is null;
    if v_shown is null then
      raise exception 'order_price_not_catalog: product % مش موجود في المساحة', new.product_id
        using errcode = '23514';
    end if;
    if new.unit_price <> v_shown then
      raise exception 'order_price_not_catalog: سعر المنتج % مش % (المتوقع %)', new.product_id, new.unit_price, v_shown
        using errcode = '23514';
    end if;
  end if;

  return new;
end
$function$;

drop trigger if exists landing_orders_price_from_catalog on public.landing_orders;
create trigger landing_orders_price_from_catalog
before insert on public.landing_orders
for each row execute function public.landing_orders_price_from_catalog();

-- (٢) الإجمالي = مجموع السطور + الشحن + الرسوم − الخصم، لأوردرات السلة اللي مالهاش `unit_price`.
--     مؤجّل لآخر الـtransaction لأن السطور بتتكتب بعد الأوردر.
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
  if new.total is null or new.unit_price is not null then
    return new;
  end if;

  select coalesce(sum(i.unit_price * i.qty), 0), count(*)
    into v_sum, v_n
    from public.landing_order_items i
   where i.order_id = new.id;

  -- أوردر من غير سطور (زي الأوردر اليدوي القديم) مفيش حاجة نقيسها.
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

drop trigger if exists landing_orders_total_matches_lines on public.landing_orders;
create constraint trigger landing_orders_total_matches_lines
after insert on public.landing_orders
deferrable initially deferred
for each row execute function public.landing_orders_total_matches_lines();

commit;
