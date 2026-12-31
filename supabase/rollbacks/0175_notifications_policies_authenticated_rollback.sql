-- 0175_notifications_policies_authenticated_rollback.sql
-- بيرجّع الـ42501 لـanon. مفيش begin/commit هنا.
alter policy notifications_select on public.notifications to public;
alter policy notifications_update on public.notifications to public;
alter policy notifications_write  on public.notifications to public;
