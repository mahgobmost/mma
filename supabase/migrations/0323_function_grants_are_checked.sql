-- 0323 — حارس على صلاحيات الدوال اللي بتتنادى من قيد أو سياسة أو فهرس.
--
-- السبب (اقرأه قبل أي ميجريشن فيه دالة جديدة):
--   * `ALTER DEFAULT PRIVILEGES ... ON SCHEMA public` هنا بيدي `service_role` بس لأي دالة جديدة.
--     فدالة جديدة بميجريشن مابتاخدش EXECUTE لـ`authenticated` ولا `anon` إلا لو الميجريشن كتب `grant`.
--   * دالة `CHECK` بتتنفّذ **بصلاحية اللي بيكتب** مش بصلاحية مالك الجدول. فدالة قيد من غير grant =
--     كل INSERT/UPDATE على الجدول بيترفض بـ403 (ده اللي حصل بعد 0313 وأوقف الإلغاء والأرشفة).
--   * نفس الكلام على دالة جوه سياسة RLS (الجدول بيقفل على الدور اللي السياسة بتخصه) وجوه فهرس تعبيري.
--   * الـtrigger functions مستثناة: بتشتغل بصلاحية صاحب الجدول.
--
-- الحارس بيقيس الحالة الحقيقية: الدور اللي **بيقدر فعلاً** يكتب/يقرا الجدول (عنده صلاحية الجدول
-- والساسية بتخصه) لازم يكون قادر ينادي الدالة. مابيشتكيش من دور مابيوصلش الجدول أصلاً.

create or replace function public.function_grants_missing()
returns table (kind text, parent text, fn text, missing_for text)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with roles(rol) as (values ('anon'), ('authenticated'), ('service_role')),
  refs as (
    select 'constraint'::text as kind, c.conrelid as rel, c.conname as parent, pg_get_constraintdef(c.oid) as def
      from pg_constraint c join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace where n.nspname = 'public'
    union all
    select 'policy', p.polrelid, p.polrelid::regclass::text,
           coalesce(pg_get_expr(p.polqual, p.polrelid), '') || ' ' ||
           coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')
      from pg_policy p join pg_class t on t.oid = p.polrelid
      join pg_namespace n on n.oid = t.relnamespace where n.nspname = 'public'
    union all
    select 'index', i.indrelid, i.indrelid::regclass::text, pg_get_indexdef(c.oid)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_index i on i.indexrelid = c.oid where n.nspname = 'public'
  ),
  used as (
    select distinct r.kind, r.parent, r.rel, f.oid as fn_oid, f.proname
      from refs r
      join pg_proc f on f.pronamespace = 'public'::regnamespace
                    and f.prokind = 'f'
                    and r.def ~ ('\m' || f.proname || '\M')
  ),
  -- الأدوار اللي بتوصل الجدول فعلاً
  reachable as (
    select u.kind, u.parent, u.proname, u.fn_oid, ro.rol
      from used u
      cross join roles ro
     where has_table_privilege(ro.rol, u.rel, 'INSERT,UPDATE,SELECT')
       and (
         u.kind <> 'policy'
         or exists (
           select 1 from pg_policy p
            where p.polrelid = u.rel
              and (coalesce(pg_get_expr(p.polqual,p.polrelid),'') || ' ' ||
                   coalesce(pg_get_expr(p.polwithcheck,p.polrelid),'')) ~ ('\m' || u.proname || '\M')
              and (p.polroles = '{0}'::oid[]  -- PUBLIC
                   or ro.rol::regrole::oid = any (p.polroles))
         )
       )
  )
  select distinct r.kind, r.parent, r.proname, r.rol
    from reachable r
   where not has_function_privilege(r.rol, r.fn_oid, 'EXECUTE')
   order by 1, 2, 3, 4;
$function$;

comment on function public.function_grants_missing() is
  'أي دالة بتتنادى من قيد CHECK أو سياسة RLS أو فهرس، والدور اللي بيوصل الجدول مش قادر يناديها. لازم ترجع صفر صفوف قبل أي دفع.';

create or replace function public.assert_function_grants()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_bad integer; v_first text;
begin
  select count(*), min(kind || ' ' || parent || ' → ' || fn || ' (' || missing_for || ')')
    into v_bad, v_first
    from public.function_grants_missing();
  if v_bad > 0 then
    raise exception 'function_grants_missing: % حالة، أولها: %', v_bad, v_first
      using hint = 'grant execute on function ... to <role>;';
  end if;
end;
$function$;

revoke execute on function public.function_grants_missing() from public;
revoke execute on function public.assert_function_grants() from public;
grant execute on function public.function_grants_missing() to authenticated, service_role;
grant execute on function public.assert_function_grants() to service_role;
