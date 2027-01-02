-- 0425: تعديل كائن في `landing-media` للمحرّر، زي الرفع والحذف.
--
-- **العيب (Muse ٢):** `0423` غطّت `insert` و`delete` بس. `update` على كائن قائم كان لسه بيمشي على سياسة
-- `0033`/الستوريج بالعضوية — يعني **viewer** يقدر يبدّل ملف صورة قائم (أو `upsert` يكتب فوقه) من غير دور.
-- القاعدة واحدة: القراية لكل عضو، والكتابة (رفع/تعديل/حذف) لأصحاب `owner`/`editor`.
--
-- Rollback: supabase/migrations/0425_landing_media_update_needs_an_editor.rollback.sql
begin;

drop policy if exists landing_media_updater_only on storage.objects;
create policy landing_media_updater_only on storage.objects
  as restrictive
  for update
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
  )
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

commit;
