-- rollback لـ 0408 — بيرجّع الدوال التلاتة لنسختهم في `0382`.
--
-- **تحذير:** الرجوع ده **بيرجّع العيوب التلاتة**: جلسة من البارامتر (أي جلسة تتعلّم)، `p_hours` بلا سقف،
-- وتعطيل المصادقة الثانية من غير جلسة موثّقة.
begin;

create or replace function public.mfa_mark_session(p_session text, p_hours integer default 12)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_key text := nullif(btrim(coalesce(p_session, '')), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_key is null then
    raise exception 'session_required' using errcode = '22023';
  end if;
  insert into public.mfa_sessions (user_id, session_id, verified_at, expires_at)
  values (v_uid, left(v_key, 200), now(), now() + make_interval(hours => greatest(coalesce(p_hours, 12), 1)))
  on conflict (user_id, session_id) do update
    set verified_at = now(), expires_at = excluded.expires_at;
end;
$function$;

create or replace function public.mfa_disable()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from public.user_mfa where user_id = v_uid;
  delete from public.mfa_backup_codes where user_id = v_uid;
  delete from public.mfa_sessions where user_id = v_uid;
end;
$function$;

create or replace function public.mfa_begin(p_secret_ciphertext text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_locked timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_secret_ciphertext is null or btrim(p_secret_ciphertext) = '' then
    raise exception 'secret_required' using errcode = '22023';
  end if;
  select locked_until into v_locked from public.user_mfa where user_id = v_uid;
  if v_locked is not null and v_locked > now() then
    raise exception 'mfa_locked' using errcode = '22023';
  end if;
  insert into public.user_mfa (user_id, secret_ciphertext, last_used_step, confirmed_at, failed_count, locked_until, updated_at)
  values (v_uid, p_secret_ciphertext, null, null, 0, null, now())
  on conflict (user_id) do update
    set secret_ciphertext = excluded.secret_ciphertext,
        last_used_step = null,
        confirmed_at = null,
        failed_count = 0,
        locked_until = null,
        updated_at = now();
  delete from public.mfa_backup_codes where user_id = v_uid;
  delete from public.mfa_sessions where user_id = v_uid;
end;
$function$;

commit;
