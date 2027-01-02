-- 0421: `user_ref` مربوط بالمستخدم اللي بيدرج — مش بقيمة من الريكوست.
--
-- **العيب المقيس (مراجعة Muse على `745c979`):** الراوت بقى يبعت `user_ref` من هوية التوكن
-- (`app/api/errors/route.ts`)، لكن **القاعدة مش بتربطه بأي حاجة**: سياسة الإدراج على `error_events`
-- بتسمح بالصف، و`0415` فتحت القراءة لصاحب الخطأ. يعني أي مستخدم مسجّل يقدر يدرج صفًا بـ`user_ref`
-- بتاع شخص تاني، والضحية هي اللي تشوفه في سجلها.
--
-- **القاعدة:** المستخدم يكتب خطأه هو. سياسة **restrictive** للإدراج: `user_ref = auth.uid()`.
-- restrictive مش permissive — بتتجمع بـAND مع أي سياسة تانية، فمابتوسّعش الصلاحية، بس بتضيّقها.
-- (صفوف الخدمة `service_role` مش خاضعة للـRLS، فمسارات السيرفر ماتتأثرش.)
--
-- Rollback: supabase/migrations/0421_error_events_user_ref_is_the_caller.rollback.sql
begin;

drop policy if exists error_events_user_ref_is_caller on public.error_events;
create policy error_events_user_ref_is_caller on public.error_events
  as restrictive
  for insert
  to authenticated
  with check (user_ref is not null and user_ref = auth.uid()::text);

commit;
