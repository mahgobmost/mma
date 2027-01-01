-- 0246 rollback: رجوع سياسات landing-media زي ما كانت قبل 0246
-- (سياسة القراءة الأصلية "landing media read own folder" ما اتلمستش أصلاً)

begin;

drop policy if exists "landing media delete" on storage.objects;

drop policy if exists "landing media write" on storage.objects;

create policy "landing media write"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'landing-media'
  and (storage.foldername(name))[1] = (
    select m.workspace_id::text
    from memberships m
    where m.user_id = auth.uid()
      and m.deleted_at is null
    limit 1
  )
);

commit;
