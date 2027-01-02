-- DESTRUCTIVE: 0382 — رجوع المصادقة الثانية (TOTP).
--
-- رجوع 0382: يشيل دوال وجداول المصادقة الثانية اللي أضافها الميجريشن.
--
-- **مدمّر بقصد:** الجداول التلاتة فيها أسرار TOTP وبصمات رموز احتياطية وجلسات عدّت التحقق. الرجوع
-- بيرجّع كل حساب مفعّل لكلمة السر لوحده، والرموز الاحتياطية المطبوعة عند الناس بتبقى بلا معنى.
-- مفيش `begin`/`commit` هنا: مجلد `destructive/` بيتنفّذ بأمر واعٍ، والقاعدة في README المجلد.
drop function if exists public.mfa_disable();
drop function if exists public.mfa_gate(text);
drop function if exists public.mfa_mark_session(text, integer);
drop function if exists public.mfa_use_backup_code(text);
drop function if exists public.mfa_set_backup_codes(text[]);
drop function if exists public.mfa_fail(integer, integer);
drop function if exists public.mfa_accept_step(bigint);
drop function if exists public.mfa_confirm(bigint);
drop function if exists public.mfa_secret();
drop function if exists public.mfa_begin(text);
drop function if exists public.mfa_state(text);
drop table if exists public.mfa_sessions;
drop table if exists public.mfa_backup_codes;
drop table if exists public.user_mfa;
