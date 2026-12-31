-- 0168_notifications_length_check_rollback.sql
-- رولباك 0168: يشيل القيدين. مفيش بيانات اتغيّرت أصلًا، فمفيش حاجة تترجع غير القيود.

alter table public.notifications drop constraint if exists notifications_title_len;
alter table public.notifications drop constraint if exists notifications_body_len;

