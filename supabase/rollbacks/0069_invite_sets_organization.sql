-- Rollback for 0069: restore the 0068 version of the function, which omitted organization_id.
-- Rolling back reintroduces the not-null failure on acceptance; it is here so the change is reversible,
-- not because the old behaviour is wanted.
begin;

create or replace function accept_workspace_invite(p_token uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_invite workspace_invites;
  v_email text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_invite from workspace_invites where token = p_token for update;
  if v_invite.id is null then raise exception 'invite_not_found'; end if;
  if v_invite.status = 'accepted' then raise exception 'invite_already_used'; end if;
  if v_invite.status = 'revoked' then raise exception 'invite_revoked'; end if;
  if v_invite.expires_at < now() then raise exception 'invite_expired'; end if;
  select email into v_email from auth.users where id = auth.uid();
  if v_email is null or lower(v_email) <> lower(v_invite.email) then
    raise exception 'invite_email_mismatch';
  end if;
  insert into memberships (workspace_id, user_id, role, team_role, created_by)
  values (v_invite.workspace_id, auth.uid(), v_invite.role, v_invite.team_role, auth.uid())
  on conflict (workspace_id, user_id) do update
    set deleted_at = null, role = excluded.role, team_role = excluded.team_role, updated_at = now();
  update workspace_invites set status = 'accepted', accepted_by = auth.uid(), accepted_at = now() where id = v_invite.id;
  return v_invite.workspace_id;
end $$;

commit;
