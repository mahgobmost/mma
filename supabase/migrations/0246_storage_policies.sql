-- 0246: سياسات التخزين على landing-media
-- ١) الرفع للمحرر+ بس (viewer مرفوعش)
-- ٢) شيل "limit 1 بدون order by" — الرفع في أي مساحة المستخدم محرر فيها
-- ٣) ضيف DELETE للمحرر+ على فولدر مساحته
-- bucket exports ميتلمسش (مقفول على الكل، والتصدير بيتحمّل من راوت السيرفر)

begin;

drop policy if exists "landing media write" on storage.objects;

create policy "landing media write"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'landing-media'
  and (storage.foldername(name))[1] in (
    select m.workspace_id::text
    from memberships m
    where m.user_id = auth.uid()
      and m.role in ('owner','editor')
      and m.deleted_at is null
  )
);

drop policy if exists "landing media delete" on storage.objects;

create policy "landing media delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'landing-media'
  and (storage.foldername(name))[1] in (
    select m.workspace_id::text
    from memberships m
    where m.user_id = auth.uid()
      and m.role in ('owner','editor')
      and m.deleted_at is null
  )
);

commit;
