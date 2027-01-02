-- سجل أخطاء داخلي — بديل مؤقت لـSentry، ومكتوب إنه مؤقت.
--
-- المشكلة: مفيش error tracking ولا tracing. أول عطل في الإنتاج بيتعرف من شكوى، مش من النظام.
-- الحل هنا: جدول بياخد الخطأ بسياقه (الراوت، المساحة، الـSHA، الوقت)، وشاشة بتقراه، وحد تنبيه.
--
-- **الرقم من main وقت الدفع.** الملف ده بلا رقم عن قصد.
--
-- اللي مابيتخزّنش أبدًا: توكن، ولا كلمة سر، ولا رقم كارت، ولا جسم رسالة. التنقية بتحصل في الكود قبل
-- الإدراج (`lib/errors/record.ts`)، والقاعدة بتفرض سقف على طول الحقول كطبقة تانية.
begin;

create table if not exists public.error_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  route text not null,
  code text,
  message text not null,
  sha text,
  user_ref text,
  context jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

alter table public.error_events enable row level security;

create index if not exists error_events_workspace_at_idx on public.error_events (workspace_id, at desc);
create index if not exists error_events_at_idx on public.error_events (at desc);

-- الكتابة: أي عضو في المساحة (الأخطاء بتحصل في الشاشات، والمشاهد كمان بيشوفها).
drop policy if exists error_events_insert on public.error_events;
create policy error_events_insert on public.error_events
  for insert to authenticated
  with check (workspace_id is null or public.is_workspace_member(workspace_id));

-- القراءة: عضو المساحة. مفيش تحديث ولا حذف من التطبيق — السجل بيتنضّف بالاحتفاظ.
drop policy if exists error_events_read on public.error_events;
create policy error_events_read on public.error_events
  for select to authenticated
  using (workspace_id is not null and public.is_workspace_member(workspace_id));

-- أخطاء السيرفر بتحصل بلا مساحة (`workspace_id is null`)، وسياسة العضو فوق مابتشوفهاش — يعني كانت
-- هتتكتب وتختفي للأبد. أدمن المنصة بيقرا الكل، وهو نفسه اللي بيقرا التنبيهات.
drop policy if exists error_events_read_admin on public.error_events;
create policy error_events_read_admin on public.error_events
  for select to authenticated
  using (public.is_platform_admin());

commit;
