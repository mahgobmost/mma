-- A workspace member may write an audit row about its own workspace.
--
-- 0001 gave audit_log a select policy and no insert policy, so the run route's "which skills did
-- this stage load" row was refused by RLS and the write failed silently: the log the owner asked
-- for existed in code and nowhere in the table. The row is written with the caller's own token, so
-- the workspace on the row has to be one the caller belongs to.
create policy audit_insert_member on audit_log
  for insert
  with check (is_workspace_member(workspace_id));
