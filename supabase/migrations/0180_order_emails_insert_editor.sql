-- 0180_order_emails_insert_editor.sql
-- `order_emails_insert` كان بيشترط is_workspace_member — يعني أي viewer يقدر **يضيف**
-- صف في سجل إيميلات العميل. القراءة تفضل للمmember (محتاجة للعرض)، والكتابة تبقى للإديتور.
alter policy order_emails_insert on public.order_emails
  with check (is_workspace_editor(workspace_id));
