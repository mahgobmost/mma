-- 0180_order_emails_insert_editor_rollback.sql
-- بيرجّع الكتابة للـviewer. مفيش begin/commit هنا.
alter policy order_emails_insert on public.order_emails
  with check (is_workspace_member(workspace_id));
