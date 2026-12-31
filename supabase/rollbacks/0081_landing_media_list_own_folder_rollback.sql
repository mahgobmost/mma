-- 0081_landing_media_list_own_folder_rollback.sql
-- ⚠️ بيرجّع ثغرة مقصودة الإصلاح: سياسة قراءة مفتوحة على bucket "landing-media"
--    لأي حد يقدر يقرا storage.objects — يعني أي عميل يقدر يسأل الـbucket عن كل الملفات
--    ويمشي على فولدرات كل المساحات. 0081 اتكتبت عشان تقفل ده بالظبط.
--    متشغّلهاش غير لو مضطر، واعرف إنك بترجّع الثغرة.
-- مفيش begin/commit هنا.
drop policy if exists "landing media read own folder" on storage.objects;
drop policy if exists "landing media read" on storage.objects;
create policy "landing media read" on storage.objects
  for select using (bucket_id = 'landing-media');
