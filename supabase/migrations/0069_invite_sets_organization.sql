-- An invitation that could not be accepted.
--
-- `memberships.organization_id` is NOT NULL, and the accept function from `0068` never set it, so
-- every acceptance failed with a not-null violation — a real invitation, a real person, and a
-- database error where a welcome should be. Found by accepting an invitation with a second account
-- instead of only testing the refusal path.
--
-- The organization is the workspace's own, not something the invite carries: an invitation grants a
-- seat in a workspace, and the workspace already belongs to exactly one organization.
begin;

create or replace function accept_workspace_invite(p_token uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_invite workspace_invites;
  v_email text;
  v_org uuid;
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

  select organization_id into v_org from workspaces where id = v_invite.workspace_id;
  if v_org is null then raise exception 'workspace_has_no_organization'; end if;

  insert into memberships (workspace_id, organization_id, user_id, role, team_role, created_by)
  values (v_invite.workspace_id, v_org, auth.uid(), v_invite.role, v_invite.team_role, auth.uid())
  on conflict (workspace_id, user_id) do update
    set deleted_at = null,
        organization_id = excluded.organization_id,
        role = excluded.role,
        team_role = excluded.team_role,
        updated_at = now();

  update workspace_invites
  set status = 'accepted', accepted_by = auth.uid(), accepted_at = now()
  where id = v_invite.id;

  return v_invite.workspace_id;
end $$;

commit;
