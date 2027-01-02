-- المصادقة الثانية (TOTP) لحساب المنصة — الجداول والدوال اللي الكود بينده عليها.
--
-- الشكل: سر مشفّر في القاعدة (AES-256-GCM بمفتاح في بيئة الخادم، مش هنا)، رموز احتياطية بصمتها بس،
-- وجلسات عدّت التحقق. **مفيش أي صلاحية لـanon أو authenticated على الجداول** — كل قراية وكتابة بتمر
-- من الدوال تحت، وهي اللي بتعرف `auth.uid()` وبتحصر كل صف على صاحبه.
--
-- الميجريشن ده إضافي بالكامل: مفيش `drop` لكائن موجود، ومفيش تحديث داتا، ومفيش بذر. الكود بيشتغل
-- قبله: `mfa_state` لو مش موجودة بترجع خطأ، والراوت بيعتبرها «مفيش مصادقة تانية» والنظام بيكمل.
begin;

-- ١) سر الحساب: صف واحد لكل مستخدم، والسر مشفّر.
create table if not exists public.user_mfa (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- `v1.<base64(iv|ciphertext)>` — مش السر الخام، ومفتاحه مش في القاعدة.
  secret_ciphertext text not null,
  -- آخر خطوة زمنية اتقبلت (٣٠ ثانية لكل خطوة): نفس الرمز مايتقبلش مرتين.
  last_used_step bigint,
  confirmed_at timestamptz,
  failed_count integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_mfa is 'سر TOTP لكل مستخدم — مشفّر، ومفيش وصول مباشر من العميل.';
comment on column public.user_mfa.last_used_step is 'آخر خطوة TOTP اتقبلت — حماية من إعادة استخدام نفس الرمز.';

-- ٢) الرموز الاحتياطية: ٨ لكل مستخدم، كل واحد بيتقبل مرة واحدة.
create table if not exists public.mfa_backup_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, code_hash)
);

create index if not exists mfa_backup_codes_live_idx on public.mfa_backup_codes (user_id) where used_at is null;

-- ٣) الجلسات اللي عدّت التحقق: مفتاحها معرّف جلسة Supabase، وبتمنع الطلب من غير رمز.
create table if not exists public.mfa_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id text not null,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (user_id, session_id)
);

create index if not exists mfa_sessions_expiry_idx on public.mfa_sessions (expires_at);

-- ٤) مفيش وصول مباشر: RLS مفعّلة، ومفيش سياسة واحدة، والصلاحيات مسحوبة.
alter table public.user_mfa enable row level security;
alter table public.mfa_backup_codes enable row level security;
alter table public.mfa_sessions enable row level security;

revoke all on table public.user_mfa from public, anon, authenticated;
revoke all on table public.mfa_backup_codes from public, anon, authenticated;
revoke all on table public.mfa_sessions from public, anon, authenticated;

-- ٥) الحالة: مفعّل؟ لازم؟ الجلسة دي عدّت؟ الرموز الاحتياطية فاضل منها كام؟
create or replace function public.mfa_state(p_session text default null)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'enrolled', coalesce(m.confirmed_at is not null, false),
    'pending', coalesce(m.confirmed_at is null and m.user_id is not null, false),
    'required', coalesce(public.is_platform_admin(), false),
    'verified', case
      when m.confirmed_at is null then true
      else exists (
        select 1 from public.mfa_sessions s
        where s.user_id = auth.uid()
          and s.expires_at > now()
          and s.session_id = coalesce(nullif(btrim(coalesce(p_session, '')), ''), nullif(auth.jwt() ->> 'session_id', ''), '')
      )
    end,
    'locked_until', m.locked_until,
    'codes_left', (
      select count(*) from public.mfa_backup_codes c
      where c.user_id = auth.uid() and c.used_at is null
    ),
    'failed_count', coalesce(m.failed_count, 0)
  )
  from (select auth.uid() as uid) caller
  left join public.user_mfa m on m.user_id = caller.uid;
$function$;

-- ٦) بدء التفعيل: سر جديد (مشفّر) مكان أي سر قديم، والتفعيل مايتمّش غير برمز.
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

  -- تفعيل جديد = رموز احتياطية جديدة وجلسات مفتوحة قديمة اتقفلت.
  delete from public.mfa_backup_codes where user_id = v_uid;
  delete from public.mfa_sessions where user_id = v_uid;
end;
$function$;

-- ٧) السر المشفّر — للراوت وقت التحقق بس (بيمر بتوكن المستخدم، ومحدش يقدر ياخده من العميل مباشرة
-- إلا وهو صاحب الحساب وبسر مشفّر أصلًا).
create or replace function public.mfa_secret()
returns text
language sql
stable
security definer
set search_path to 'public'
as $function$
  select secret_ciphertext from public.user_mfa where user_id = auth.uid();
$function$;

-- ٨) تأكيد التفعيل: أول رمز صح بيقفل التسجيل، وبيتسجل كخطوة مستخدمة (مايتقبلش تاني).
create or replace function public.mfa_confirm(p_step bigint)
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
  update public.user_mfa
     set confirmed_at = now(),
         last_used_step = greatest(coalesce(last_used_step, 0), coalesce(p_step, 0)),
         failed_count = 0,
         locked_until = null,
         updated_at = now()
   where user_id = v_uid;
  if not found then
    raise exception 'mfa_not_started' using errcode = '22023';
  end if;
end;
$function$;

-- ٩) قبول خطوة: الحماية من إعادة الاستخدام في جملة واحدة ذرّية — طلبان متزامنان بنفس الرمز
-- واحد بس فيهم بيرجع `true`.
create or replace function public.mfa_accept_step(p_step bigint)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_ok boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.user_mfa
     set last_used_step = p_step,
         failed_count = 0,
         locked_until = null,
         updated_at = now()
   where user_id = v_uid
     and confirmed_at is not null
     and (last_used_step is null or last_used_step < p_step);
  v_ok := found;
  return v_ok;
end;
$function$;

-- ١٠) فشل محاولة: عدّاد، وبعد ٨ فشل ورا بعض قفل ربع ساعة.
create or replace function public.mfa_fail(p_limit integer default 8, p_lock_minutes integer default 15)
returns timestamptz
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_until timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.user_mfa
     set failed_count = failed_count + 1,
         locked_until = case
           when failed_count + 1 >= greatest(coalesce(p_limit, 8), 1)
             then now() + make_interval(mins => greatest(coalesce(p_lock_minutes, 15), 1))
           else locked_until
         end,
         updated_at = now()
   where user_id = v_uid
   returning locked_until into v_until;
  return v_until;
end;
$function$;

-- ١١) حفظ الرموز الاحتياطية (بصمات بس) — بعد التأكيد.
create or replace function public.mfa_set_backup_codes(p_hashes text[])
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.user_mfa where user_id = v_uid and confirmed_at is not null) then
    raise exception 'mfa_not_enrolled' using errcode = '22023';
  end if;
  delete from public.mfa_backup_codes where user_id = v_uid;
  insert into public.mfa_backup_codes (user_id, code_hash)
  select v_uid, h from unnest(coalesce(p_hashes, array[]::text[])) as h
  where h is not null and btrim(h) <> '';
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

-- ١٢) استهلاك رمز احتياطي: مرة واحدة، والشرط في نفس جملة التحديث.
create or replace function public.mfa_use_backup_code(p_hash text)
returns boolean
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
  update public.mfa_backup_codes
     set used_at = now()
   where user_id = v_uid
     and code_hash = p_hash
     and used_at is null;
  return found;
end;
$function$;

-- ١٣) تسجيل إن الجلسة دي عدّت التحقق.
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

-- ١٤) البوابة: الجلسة دي مسموح لها؟ (المستخدم مش مفعّل = مسموح، زي الأول.)
create or replace function public.mfa_gate(p_session text default null)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case
    when not exists (
      select 1 from public.user_mfa m where m.user_id = auth.uid() and m.confirmed_at is not null
    ) then true
    else exists (
      select 1 from public.mfa_sessions s
      where s.user_id = auth.uid()
        and s.expires_at > now()
        and s.session_id = coalesce(nullif(btrim(coalesce(p_session, '')), ''), nullif(auth.jwt() ->> 'session_id', ''), '')
    )
  end;
$function$;

-- ١٥) تعطيل: بيمسح السر والرموز والجلسات. الراوت بيتأكد من كلمة السر قبل ما يناديها.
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

-- ١٦) الصلاحيات: التنفيذ للمسجّل بس، ومن غير `public`.
revoke all on function public.mfa_state(text) from public, anon;
revoke all on function public.mfa_begin(text) from public, anon;
revoke all on function public.mfa_secret() from public, anon;
revoke all on function public.mfa_confirm(bigint) from public, anon;
revoke all on function public.mfa_accept_step(bigint) from public, anon;
revoke all on function public.mfa_fail(integer, integer) from public, anon;
revoke all on function public.mfa_set_backup_codes(text[]) from public, anon;
revoke all on function public.mfa_use_backup_code(text) from public, anon;
revoke all on function public.mfa_mark_session(text, integer) from public, anon;
revoke all on function public.mfa_gate(text) from public, anon;
revoke all on function public.mfa_disable() from public, anon;

grant execute on function public.mfa_state(text) to authenticated;
grant execute on function public.mfa_begin(text) to authenticated;
grant execute on function public.mfa_secret() to authenticated;
grant execute on function public.mfa_confirm(bigint) to authenticated;
grant execute on function public.mfa_accept_step(bigint) to authenticated;
grant execute on function public.mfa_fail(integer, integer) to authenticated;
grant execute on function public.mfa_set_backup_codes(text[]) to authenticated;
grant execute on function public.mfa_use_backup_code(text) to authenticated;
grant execute on function public.mfa_mark_session(text, integer) to authenticated;
grant execute on function public.mfa_gate(text) to authenticated;
grant execute on function public.mfa_disable() to authenticated;

commit;
