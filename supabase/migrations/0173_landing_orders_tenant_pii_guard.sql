-- 0173_landing_orders_tenant_pii_guard.sql
-- العيب: عمود `workspace_id` في `landing_orders` كان قابل للتغيير بـUPDATE.
--   سياسة `landing_orders_update` بتشترط **عضوية** (viewer مقبول) على الصف القديم،
--   والـWITH CHECK بيشترط عضوية على الـworkspace الجديد. يعني أي member في مساحة،
--   وعضو في مساحة تانية، يقدر ينقل الأوردر — وكل بيانات العميل معاه — لمساحته.
--   وكمان الـviewer كان يقدر يعدّل اسم/تليفون/عنوان العميل (الأعمدة المالية محميّة، الـPII لأ).
-- الإصلاح: trigger واحد BEFORE UPDATE:
--   1) workspace_id ممنوع يتغيّر — لأي حد، بما فيهم service_role.
--   2) name/phone/address/governorate/email للإديتور بس (service role بيمرّ زي ما هو).
create or replace function public.guard_order_immutable_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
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
     or new.governorate is distinct from old.governorate
     or new.email       is distinct from old.email then
    raise exception 'order_pii_editor_only: بيانات العميل (الاسم · التليفون · العنوان · المحافظة · الإيميل) للإديتور بس'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_order_immutable_columns on public.landing_orders;
create trigger guard_order_immutable_columns
  before update on public.landing_orders
  for each row execute function public.guard_order_immutable_columns();
