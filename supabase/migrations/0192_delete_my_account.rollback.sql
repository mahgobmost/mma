-- Rollback for 0192 — the schema, not the accounts.
--
-- Dropping the function does not reopen an account that was closed with it: the rows it wrote (the closure,
-- the closed workspaces, the banned login) are data, and this script leaves them. Reopening a closed account
-- is a decision with a person on the other end, not a rollback.
begin;

drop function if exists public.delete_my_account();
drop function if exists public.my_sessions();

drop policy if exists account_closure_own on public.account_closure;
drop table if exists public.account_closure;

notify pgrst, 'reload schema';

commit;
