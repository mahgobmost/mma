-- 0334 — الكوبون بيتقفل قبل عدّ استخداماته، فالاستخدام الأخير مايتاخدش مرتين.
--
-- العيب (المقاس): كوبون max_uses = 1، أوردرين متزامنين على نفس الكوبون — الاتنين عدّوا
-- coupon_validate (كل واحد شاف 0 استخدام)، والاتنين اتسجلوا: coupon_redemptions = 2 على حد 1.
-- السبب: coupon_validate بتعدّ الصفوف من غير أي قفل، والاستخدام بيتكتب بعدها في نفس المعاملة.
--
-- الإصلاح: `for update` على صف الكوبون. المعاملة التانية بتستنى الأولى تقفل، وبعدها عدّها
-- بيشوف الاستخدام المسجّل فترفض بـcoupon_exhausted. القفل بيتفك مع نهاية المعاملة.
--
-- مفيش begin;/commit; جوه الملف · مفيش drop/delete/update.

CREATE OR REPLACE FUNCTION public.coupon_validate(p_workspace uuid, p_code text, p_goods numeric)
 RETURNS coupons
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_c    public.coupons;
  v_used integer;
begin
  if nullif(btrim(coalesce(p_code, '')), '') is null then
    raise exception 'coupon_missing: اكتب كود الكوبون' using errcode = '22023';
  end if;

  -- 0334: قفل صف الكوبون قبل عدّ الاستخدامات. من غير القفل، أوردرين متزامنين بيعدّوا
  -- فحص max_uses في نفس اللحظة ويستخدموا آخر استخدام مرتين (اتقاس: max_uses=1 اتستخدم مرتين).
  select * into v_c
    from public.coupons c
   where c.workspace_id = p_workspace
     and upper(c.code) = upper(btrim(p_code))
   limit 1
   for update;

  if not found then
    raise exception 'coupon_not_found: الكوبون % مش موجود', btrim(p_code) using errcode = '22023';
  end if;

  if not v_c.active then
    raise exception 'coupon_inactive: الكوبون % مش متاح حاليًا', v_c.code using errcode = '22023';
  end if;

  if v_c.starts_at is not null and v_c.starts_at > now() then
    raise exception 'coupon_not_started: الكوبون % لسه مابدأش (يبدأ %)', v_c.code, v_c.starts_at using errcode = '22023';
  end if;

  if v_c.ends_at is not null and v_c.ends_at < now() then
    raise exception 'coupon_expired: الكوبون % انتهى في %', v_c.code, v_c.ends_at using errcode = '22023';
  end if;

  if v_c.min_total is not null and coalesce(p_goods, 0) < v_c.min_total then
    raise exception 'coupon_min_total: الكوبون % محتاج أوردر بحد أدنى % (إجمالي البضاعة الحالي %)',
      v_c.code, v_c.min_total, coalesce(p_goods, 0) using errcode = '22023';
  end if;

  if v_c.max_uses is not null then
    select count(*) into v_used from public.coupon_redemptions r where r.coupon_id = v_c.id;
    if v_used >= v_c.max_uses then
      raise exception 'coupon_exhausted: الكوبون % خلص (استُخدم % من %)',
        v_c.code, v_used, v_c.max_uses using errcode = '22023';
    end if;
  end if;

  return v_c;
end
$function$
