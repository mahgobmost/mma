-- 0268: سياسة UPDATE على blocked_phones للمحرر+
-- INSERT و DELETE كانوا موجودين بالفعل (blocked_phones_insert / blocked_phones_delete)، الناقص كان UPDATE بس.

begin;

drop policy if exists blocked_phones_update on public.blocked_phones;

create policy blocked_phones_update on public.blocked_phones
  for update to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

commit;
