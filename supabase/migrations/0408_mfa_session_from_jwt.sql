-- 0408: المصادقة الثانية — الجلسة من التوكن، السقف ١٢ ساعة، والتعطيل لازم جلسة موثّقة.
--
-- **العيوب المقيسة في `0382` (مراجعة مستقلة على `097bf9d`):**
--   ١) `mfa_mark_session(p_session, p_hours)` بتاخد **معرّف الجلسة من البارامتر**، وممنوحة لـ`authenticated`.
--      يعني أي مستخدم مسجّل يقدر يعلّم **أي** جلسة (حتى جلسة تانية) كأنها عدّت التحقق. و`p_hours` بلا سقف:
--      `make_interval(hours => 87600)` = عشر سنين تحقق.
--   ٢) `mfa_disable()` بتمسح السر والرموز والجلسات **بمجرد ما يكون فيه توكن** — مفيش شرط إن الجلسة دي
--      عدّت التحقق. الراوت بيتأكد من كلمة السر بس، فتوكن مسروق + كلمة سر = تعطيل المصادقة الثانية.
--   ٣) `mfa_begin()` بتصفّر `confirmed_at` في مسار `on conflict` — إعادة التسجيل بتلغي تأكيد حساب متأكّد.
--
-- **القاعدة اللي الملف ده بيحققها:** الجلسة اللي بتتعلّم كـ«عدّت التحقق» هي **الجلسة اللي جاية في التوكن
-- نفسه** (`request.jwt.claims -> 'session_id'`) — مش حاجة الكلاينت بيقولها. والسقف ١٢ ساعة.
--
-- **ليه التوقيع زي ما هو:** `mfa_mark_session(text, integer)` بتفضل بنفس الشكل عشان النداءات الحالية
-- ماتقعش (PostgREST بينادي بالاسم). البارامتر `p_session` بقى **متجاهَل** ومكتوب في التعليق — القراية
-- بقت من التوكن. لو الكود الجديد ندى `mfa_mark_session(p_hours)` بس، هيتعمل overload تاني في ميجريشن لاحق.
begin;

create or replace function public.mfa_mark_session(p_session text default null, p_hours integer default 12)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_sid text := nullif(btrim(coalesce(auth.jwt() ->> 'session_id', '')), '');
  v_hours integer := least(greatest(coalesce(p_hours, 12), 1), 12);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  -- p_session متجاهَل بقصد: الجلسة بتتقرا من التوكن. معرّف جلسة جاي من الكلاينت = أي جلسة تتعلّم.
  if v_sid is null then
    raise exception 'session_required' using errcode = '22023';
  end if;
  insert into public.mfa_sessions (user_id, session_id, verified_at, expires_at)
  values (v_uid, left(v_sid, 200), now(), now() + make_interval(hours => v_hours))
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
  v_sid text := nullif(btrim(coalesce(auth.jwt() ->> 'session_id', '')), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  -- التعطيل بيلغي حماية الحساب: لازم الجلسة دي تكون عدّت التحقق فعلًا.
  if v_sid is null or not exists (
    select 1 from public.mfa_sessions s
     where s.user_id = v_uid and s.session_id = left(v_sid, 200) and s.expires_at > now()
  ) then
    raise exception 'mfa_not_verified' using errcode = '42501';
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
        -- **ماتصفّرش التأكيد:** حساب متأكّد بيعيد التسجيل بسر جديد يفضل متأكّد لحد ما يأكّد الجديد.
        confirmed_at = public.user_mfa.confirmed_at,
        failed_count = 0,
        locked_until = null,
        updated_at = now();

  -- تفعيل جديد = رموز احتياطية جديدة، والجلسات الموثّقة القديمة تتقفل (السر اتغيّر).
  delete from public.mfa_backup_codes where user_id = v_uid;
  delete from public.mfa_sessions where user_id = v_uid;
end;
$function$;

revoke all on function public.mfa_mark_session(text, integer) from public, anon;
revoke all on function public.mfa_disable() from public, anon;
revoke all on function public.mfa_begin(text) from public, anon;
grant execute on function public.mfa_mark_session(text, integer) to authenticated, service_role;
grant execute on function public.mfa_disable() to authenticated, service_role;
grant execute on function public.mfa_begin(text) to authenticated, service_role;

commit;
