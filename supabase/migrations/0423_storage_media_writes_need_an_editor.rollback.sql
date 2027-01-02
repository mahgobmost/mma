-- 0423 (رجوع) — السياسات المقيدة تتشال، فيرجع أي عضو (حتى المشاهد) يقدر يرفع ويمسح.
-- للطوارئ بس لو مسار رفع شرعي كان بيستخدم عضو بدور تاني.
begin;
drop policy if exists landing_media_writer_only on storage.objects;
drop policy if exists landing_media_deleter_only on storage.objects;
commit;
