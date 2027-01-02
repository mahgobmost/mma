-- 0418: دوال المصادقة الثانية تبقى `service_role` بس.
--
-- **العيب المقيس (مراجعة Muse على `e72bd44`):** الدوال ممنوحة لـ`authenticated` (و`0408` أعاد منح تلاتة
-- صراحة بعد ما كان السحب من `public, anon` بس). النتيجة: توكن مسروق بينادي `mfa_mark_session` فيعلّم
-- جلسته «عدّت التحقق» **بلا أي عامل ثاني**، وبعدها `mfa_disable` (اللي بيشترط جلسة موثّقة) يلغي
-- المصادقة الثانية. و`mfa_begin` بيستبدل السر ويمسح الرموز والجلسات بلا تحقق.
--
-- **القاعدة:** الدوال دي مش واجهة للمستخدم — هي أداة داخلية للراوتات. الراوت هو اللي يتحقق من الجلسة
-- (`askerOf`) ومن كلمة السر أو العامل الثاني، وبعدها ينادي بمفتاح الخدمة (`mfaClient()` في
-- `lib/mfa/server.ts`). سحب `execute` من `authenticated`/`anon`/`public` بيقفل الطريق المباشر على
-- PostgREST، والمنح لـ`service_role` بيبقي الراوتات شغالة.
--
-- Rollback: supabase/migrations/0418_mfa_functions_service_role.rollback.sql
do $do$
declare
  fn text;
  sig text;
  granted text[] := array[]::text[];
begin
  foreach fn in array array['mfa_begin','mfa_confirm','mfa_disable','mfa_mark_session','mfa_state','mfa_secret','mfa_fail','mfa_accept_step','mfa_use_backup_code','mfa_set_backup_codes']
  loop
    select format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
      into sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = fn
     order by length(p.prosrc) desc
     limit 1;

    if sig is null then
      raise notice '0418: % مش موجودة — اتخطت', fn;
      continue;
    end if;

    execute format('revoke all on function %s from authenticated', sig);
    execute format('revoke all on function %s from anon', sig);
    execute format('revoke all on function %s from public', sig);
    execute format('grant execute on function %s to service_role', sig);
    granted := granted || sig;
  end loop;

  if array_length(granted, 1) is null then
    raise exception '0418: مفيش ولا دالة اتلقت — راجع الأسماء قبل التطبيق';
  end if;
  raise notice '0418: اتقفلت % دالة على service_role', array_length(granted, 1);
end $do$;
