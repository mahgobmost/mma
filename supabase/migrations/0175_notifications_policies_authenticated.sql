-- 0175_notifications_policies_authenticated.sql
-- B2-5: سياسات `notifications` متكتوبة لدور `public` (بيشمل anon) والدالة
--       is_workspace_member مش executable لـanon → anon بياخد 42501 إيرور بدل صفر صفوف.
--       الحل: السياسات تبقى لـauthenticated بس (service_role بيتخطى RLS أصلاً).
alter policy notifications_select on public.notifications to authenticated;
alter policy notifications_update on public.notifications to authenticated;
alter policy notifications_write  on public.notifications to authenticated;
