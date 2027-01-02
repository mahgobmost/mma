-- 0423: وسائط المتجر — الكتابة للمحرّر مش لأي عضو.
--
-- **العيب المقيس (٢ يناير):** سياسات `storage.objects` على `landing-media` بتشترط **العضوية**
-- (`workspace_id in (select … from memberships where user_id = auth.uid() and deleted_at is null)`)
-- **بس مش الدور**. يعني أي **viewer** في المساحة يقدر يرفع صورة للمتجر أو **يمسح** صوره — والمشاهد
-- المفروض يقرا بس.
--
-- **القاعدة:** القراية لكل عضو (المشاهد لازم يشوف صور المتجر)، والكتابة (insert/delete) لأصحاب
-- `owner`/`editor` بس. الحل **restrictive** مش تعديل على السياسات الموجودة: السياسة المقيدة بتتجمع
-- بـAND مع أي سياسة permissive، فبتضيّق ومابتوسّعش — ومش محتاج أعرف أسماء السياسات الحالية عشان أعدّلها.
--
-- **`public = true` على البَكِت قرار مش سهو:** صور المتجر عامة زي أي CDN متجر — الرابط نفسه هو الإذن،
-- والصور بتظهر في صفحة عامة أصلاً. اللي بيتحمّى هنا هو **مين يقدر يكتب**، مش مين يقدر يقرا.
--
-- Rollback: supabase/migrations/0423_storage_media_writes_need_an_editor.rollback.sql
begin;

drop policy if exists landing_media_writer_only on storage.objects;
create policy landing_media_writer_only on storage.objects
  as restrictive
  for insert
  to authenticated
  with check (
    bucket_id <> 'landing-media'
    or exists (
      select 1
        from public.memberships m
       where m.user_id = auth.uid()
         and m.deleted_at is null
         and m.role in ('owner', 'editor')
         and m.workspace_id::text = (storage.foldername(name))[1]
    )
  );

drop policy if exists landing_media_deleter_only on storage.objects;
create policy landing_media_deleter_only on storage.objects
  as restrictive
  for delete
  to authenticated
  using (
    bucket_id <> 'landing-media'
    or exists (
      select 1
        from public.memberships m
       where m.user_id = auth.uid()
         and m.deleted_at is null
         and m.role in ('owner', 'editor')
         and m.workspace_id::text = (storage.foldername(name))[1]
    )
  );

commit;
