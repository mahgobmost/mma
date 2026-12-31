-- 0058_exports_bucket_rollback.sql
-- بيرجّع الحالة قبل 0058: يشيل سياسة المنع على الـbucket ويحذف الـbucket نفسه.
-- بيترفض لو فيه ملفات جوّه الـbucket — الحذف هيكسر الـFK وبيضيّع بيانات.
-- مفيش begin/commit هنا.
do $$
declare n int;
begin
  select count(*) into n from storage.objects where bucket_id = 'exports';
  if n > 0 then
    raise exception 'REFUSED 0058 rollback: % ملف لسه جوّه bucket "exports" — انقلهم أو امسحهم الأول', n;
  end if;
end $$;

drop policy if exists exports_deny_anon on storage.objects;
drop policy if exists exports_deny_authenticated on storage.objects;
delete from storage.buckets where id = 'exports';
