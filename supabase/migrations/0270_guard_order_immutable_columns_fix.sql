-- 0270: إصلاح guard_order_immutable_columns بعد حذف landing_orders.email (0261)
-- العيب: التريجر لسه بيقارن new.email/old.email، والعمود اتشال. أي UPDATE بيوصل للفرع ده
-- بيرمي: record "new" has no field "email" (خطأ 500 بدل الرسالة الصح order_pii_editor_only).
-- المسار ده مش متاح من العميل دلوقتي (سياسة UPDATE على landing_orders للـowner بس، والـowner
-- بيعدي من is_workspace_editor، والـservice_role بيرجع من أول السطر) — بس ده فخ لازم يتقفل.
-- الإصلاح: شيل الإيميل من قايمة الحقول. الإيميل بقى في order_contacts ومحمي بسياسة المحرر هناك.

begin;

create or replace function public.guard_order_immutable_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'order_tenant_immutable: workspace_id ممنوع يتغيّر'
      using errcode = '42501';
  end if;

  -- service role / webhooks (مفيش مستخدم) بتعدي
  if auth.uid() is null then
    return new;
  end if;

  if public.is_workspace_editor(old.workspace_id) then
    return new;
  end if;

  if new.name        is distinct from old.name
     or new.phone       is distinct from old.phone
     or new.address     is distinct from old.address
     or new.governorate is distinct from old.governorate then
    raise exception 'order_pii_editor_only: بيانات العميل (الاسم · التليفون · العنوان · المحافظة) للإديتور بس'
      using errcode = '42501';
  end if;

  return new;
end
$function$;

revoke all on function public.guard_order_immutable_columns() from public, anon, authenticated;

commit;
