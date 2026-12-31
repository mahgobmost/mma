-- 0060_landing_media_bucket_rollback.sql
-- بيرجّع الحالة قبل 0060: يشيل سياسات الـbucket ويحذفه.
-- **اتطبّق رولباك 0081 الأول** — 0081 مستبدل سياسة القراءة اللي 0060 عملها.
-- بيترفض لو فيه ملفات جوّه الـbucket (13 ملف دلوقتي). مفيش begin/commit هنا.
do $$
declare n int;
begin
  select count(*) into n from storage.objects where bucket_id = 'landing-media';
  if n > 0 then
    raise exception 'REFUSED 0060 rollback: % ملف لسه جوّه bucket "landing-media" — انقلهم أو امسحهم الأول', n;
  end if;
end $$;

drop policy if exists "landing media read" on storage.objects;
drop policy if exists "landing media read own folder" on storage.objects;
drop policy if exists "landing media write" on storage.objects;
delete from storage.buckets where id = 'landing-media';
