-- 0079_landing_media_video_rollback.sql
-- بيرجّع سقف الحجم وقايمة الـmime لأنهم كانوا فاضيين قبل 0079 (0060 مكتبهمش).
-- يعني الـbucket بيرجع من غير سقف ومن غير قايمة — أي نوع وأي حجم هيتقبل من storage،
-- والتقييد هيفضل على الـuploader بس. ده تراجع أمني مقصود ومكتوب هنا.
-- مفيش begin/commit هنا.
update storage.buckets
   set file_size_limit = null,
       allowed_mime_types = null
 where id = 'landing-media';
