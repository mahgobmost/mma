-- 0270 rollback: إرجاع النسخة اللي بتقارن new.email — تنبيه: دي مكسورة بعد 0261 (العمود مش موجود).
-- الـrollback ده للتوثيق بس؛ الأفضل ماترجعوش.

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

  if auth.uid() is null then
    return new;
  end if;

  if public.is_workspace_editor(old.workspace_id) then
    return new;
  end if;

  if new.name        is distinct from old.name
     or new.phone       is distinct from old.phone
     or new.address     is distinct from old.address
     or new.governorate is distinct from old.governorate
     or new.email       is distinct from old.email then
    raise exception 'order_pii_editor_only: بيانات العميل (الاسم · التليفون · العنوان · المحافظة · الإيميل) للإديتور بس'
      using errcode = '42501';
  end if;

  return new;
end
$function$;

revoke all on function public.guard_order_immutable_columns() from public, anon, authenticated;

commit;
