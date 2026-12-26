-- Rollback for 0068: invitations and the team-role label go away; memberships themselves stay.
begin;

drop function if exists workspace_members(uuid);
drop function if exists accept_workspace_invite(uuid);
drop table if exists workspace_invites;
alter table memberships drop constraint if exists memberships_team_role_check;
alter table memberships drop column if exists team_role;

commit;
