-- rollback of 0237: restore the previous delete_my_account() (the 0192 body with the 0229 ban value).
-- An account already anonymised by the new function stays anonymised: the old address is gone.
begin;
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth, pg_temp
as $fn$
declare v_uid uuid := auth.uid(); v_spaces uuid[];
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if exists (select 1 from public.account_closure c where c.user_id = v_uid) then
    raise exception 'already_closed' using errcode = 'P0001'; end if;
  insert into public.account_closure (user_id) values (v_uid);
  select coalesce(array_agg(w.id), '{}') into v_spaces from public.workspaces w
   where w.owner_id = v_uid and w.deleted_at is null;
  update public.workspaces set deleted_at = now(), updated_at = now() where id = any(v_spaces);
  update public.memberships set deleted_at = now(), updated_at = now()
   where workspace_id = any(v_spaces) and user_id <> v_uid and deleted_at is null;
  update public.org_members set deleted_at = now(), updated_at = now()
   where deleted_at is null and (user_id = v_uid
     or organization_id in (select w.organization_id from public.workspaces w where w.id = any(v_spaces) and w.organization_id is not null));
  update public.memberships set deleted_at = now(), updated_at = now()
   where user_id = v_uid and deleted_at is null;
  delete from auth.sessions where user_id = v_uid;
  delete from auth.refresh_tokens where user_id = v_uid::text;
  update auth.users set deleted_at = now(), banned_until = '2999-01-01T00:00:00Z', updated_at = now() where id = v_uid;
end;
$fn$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
commit;
