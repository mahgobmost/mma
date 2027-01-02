-- 0419: `ops_alert_raise` و`cart_mark_recovered` للخادم بس.
--
-- **العيب المقيس (مراجعة Muse على `e72bd44`):** الاتنين كانوا ممنوحين لـ`anon` — أي زائر يقدر يرفع تنبيه
-- منصة (إغراق/تضليل)، ويعلّم سلة إنها «رجعت أوردر» بأي توكن. السحب من `anon` اتنفّذ على الحي، و**المنح
-- لـ`authenticated` لسه موجود**: أي مستخدم مسجّل يقدر يزوّر تنبيه منصة.
--
-- **القاعدة:** الاتنين أدوات سيرفر. اللي بيناديهم:
--   • `ops_alert_raise` — `/api/jobs/alerts` بمفتاح الكرون، وبيكتب بعميل الخدمة (`runWriter()`).
--   • `cart_mark_recovered` — `/api/store/cart-order`، وبينادي بـ`publicReader()` (مفتاح الخدمة) مش بكلاينت
--     الزائر. الوصول من المتصفح مباشرةً مالوش لازمة ولا معنى.
--
-- Rollback: supabase/migrations/0419_alert_and_recover_are_server_only.rollback.sql
do $do$
declare
  fn text;
  sig text;
  done_count int := 0;
begin
  foreach fn in array array['ops_alert_raise','cart_mark_recovered']
  loop
    select format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
      into sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = fn
     order by length(p.prosrc) desc
     limit 1;

    if sig is null then
      raise notice '0419: % مش موجودة — اتخطت', fn;
      continue;
    end if;

    execute format('revoke all on function %s from authenticated', sig);
    execute format('revoke all on function %s from anon', sig);
    execute format('revoke all on function %s from public', sig);
    execute format('grant execute on function %s to service_role', sig);
    done_count := done_count + 1;
  end loop;

  if done_count = 0 then
    raise exception '0419: مفيش ولا دالة اتلقت — راجع الأسماء قبل التطبيق';
  end if;
  raise notice '0419: اتقفلت % دالة على service_role', done_count;
end $do$;
