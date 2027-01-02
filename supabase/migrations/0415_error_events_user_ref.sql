-- 0415: الخطأ بيتسجل لصاحبه — `user_ref` + سياسة قراءة «أخطائي أنا».
--
-- **العيب المقيس:** `POST /api/errors` كان بيرجع `42501` على أي خطأ قبل ما المستخدم يبقى عضو في مساحة،
-- لأن `RETURNING` بيتحكم بسياسة SELECT وصف `workspace_id = null` مش مرئي للعضو. اتصلح في الكود (مفيش
-- `.select()` من غير مساحة)، والملف ده بيكمّل النص: المستخدم يشوف أخطاءه هو، مش أخطاء السيرفر كلها.
--
-- **القرار المرفوض:** فتح `workspace_id IS NULL` لكل `authenticated` في `error_events_read` — بيسرّب كل
-- أخطاء السيرفر لأي مستخدم. السياسة هنا بتفتح القراءة على **صف المستخدم نفسه** بس.
--
-- `user_ref` نص مش `uuid`: الصفوف القديمة مالهاش مستخدم، والعمود nullable بلا default، والقراءة بتقارنه
-- بـ`auth.uid()::text` (نفس شكل الكتابة).
--
-- Rollback: supabase/migrations/0415_error_events_user_ref.rollback.sql
begin;

alter table public.error_events
  add column if not exists user_ref text;

-- سياسة إضافية (permissive بتتجمع بـOR مع الموجودة): صاحب الخطأ يشوفه حتى لو بلا مساحة.
drop policy if exists error_events_read_own on public.error_events;
create policy error_events_read_own on public.error_events
  for select
  to authenticated
  using (user_ref is not null and user_ref = auth.uid()::text);

commit;
