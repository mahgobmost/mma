-- Rollback لـ0425: سياسة التعديل بتتشال، و`update` بيرجع لقاعدة العضوية اللي كانت قبلها.
begin;
drop policy if exists landing_media_updater_only on storage.objects;
commit;
