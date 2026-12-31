-- DESTRUCTIVE: drops notification_reads, including every «مقروء» a person recorded after 0185. Not for routine rollback: take a backup first.
--
-- 0185_notification_reads_rollback.sql
-- بترجّع الحالة القديمة: «مقروء» على صف الإشعار نفسه. مابتلمسش جدول notifications.
drop table if exists public.notification_reads;
