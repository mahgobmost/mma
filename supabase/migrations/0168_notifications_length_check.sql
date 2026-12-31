-- 0168_notifications_length_check.sql
-- حزام تاني على طول نص الإشعار، بعد ما راوت /api/landing/order بقى بينادي notify_new_order
-- والدالة هي اللي بتبني النص من صف الأوردر.
--
-- الحدّين: العنوان ٢٠٠ حرف · الجسم ٥٠٠ حرف. الدالة نفسها بتكتب `left(...,200)` و`left(...,500)`،
-- و`lib/notify/notify.ts` بيقص العنوان على ٢٠٠ — فالاتنين جوّه الحد.
--
-- `not valid` مقصودة: القيد بيتفرض على كل كتابة جديدة من دلوقتي، ومابيفحصش الصفوف القديمة.
-- السبب: فيه صف واحد قديم جسمه ٦٤٦ حرف (event=run_finished). من غير `not valid` الإضافة هتفشل.
-- لو حبيت القيد يبقى مفعّل على القديم كمان، بعد تنظيف الصف ده:
--   alter table public.notifications validate constraint notifications_body_len;
begin;

alter table public.notifications drop constraint if exists notifications_title_len;
alter table public.notifications add constraint notifications_title_len
  check (char_length(title) <= 200) not valid;

alter table public.notifications drop constraint if exists notifications_body_len;
alter table public.notifications add constraint notifications_body_len
  check (char_length(body) <= 500) not valid;

commit;
