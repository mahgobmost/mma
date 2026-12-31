-- 0185_notification_reads.sql
--
-- «مقروء» مش حالة في صف الإشعار — هو حالة بين شخص وإشعار.
-- الإشعارات دلوقتي كلها على مستوى المساحة (`user_id = null`)، و`notifications.read_at` عمود واحد على
-- الصف: أول واحد يعلّم إشعار مقروء بيعلّمه مقروء لكل الفريق، ومحدش يقدر يعلّم حاجة مقروءة لنفسه بس.
-- والصف مالوش مستخدم أصلًا، فمفيش عمود يقدر يشيل «مقروء عند مين».
--
-- الجدول ده بيحل ده: صف واحد لكل (إشعار، مستخدم)، و`read_at` بتاعته. القراءة `left join` عليه،
-- والكتابة `upsert` على المفتاح. `notifications.read_at` بيفضل زي ما هو للسجلات القديمة وللإرسال.
create table if not exists public.notification_reads (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);

create index if not exists notification_reads_user_idx
  on public.notification_reads (user_id, read_at desc);

alter table public.notification_reads enable row level security;

-- صف الشخص نفسه بس: يقرا ويعلّم مقروء لنفسه، ومابيشوفش صفوف غيره.
drop policy if exists notification_reads_own on public.notification_reads;
create policy notification_reads_own on public.notification_reads for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.notifications n
      join public.memberships m on m.workspace_id = n.workspace_id
      where n.id = notification_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

grant select, insert, update, delete on public.notification_reads to authenticated;
