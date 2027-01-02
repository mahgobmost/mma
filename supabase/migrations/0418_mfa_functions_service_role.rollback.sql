-- 0418 (رجوع) — الدوال ترجع ممنوحة لـ`authenticated` زي ما كانت.
--
-- الرجوع بيرجّع الثغرة (توكن مسروق يعلّم جلسته موثّقة)، فهو للطوارئ بس: لو الراوتات اتكسرت لأي سبب،
-- رجّع المنح وبعدها صلّح الراوت. مابيرجّعش المنح لـ`anon`/`public` — الاتنين ما كانش لهم لازمة.
do $do$
declare
  fn text;
  sig text;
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
      continue;
    end if;

    execute format('grant execute on function %s to authenticated', sig);
  end loop;
end $do$;
