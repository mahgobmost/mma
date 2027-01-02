-- 0419 (رجوع) — المنح ترجع لـ`authenticated` زي ما كانت.
--
-- الرجوع بيرجّع الثغرة (مستخدم مسجّل يزوّر تنبيه منصة أو يعلّم سلة بأوردر). للطوارئ بس لو مسار سيرفر
-- كان لسه بينادي بكلاينت المستخدم. مابيرجّعش `anon` — النداء بـanon مرفوض بالتصميم.
do $do$
declare
  fn text;
  sig text;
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
      continue;
    end if;

    execute format('grant execute on function %s to authenticated', sig);
  end loop;
end $do$;
