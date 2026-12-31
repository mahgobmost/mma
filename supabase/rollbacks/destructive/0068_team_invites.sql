-- DESTRUCTIVE: drops workspace_invites which holds real rows. Not for routine rollback. Requires a backup and an explicit decision.
--
-- It lives in `destructive/` on purpose: the folder is the warning. `scripts/rollback-guard.mjs`
-- refuses to run it without --i-know-this-deletes-data, and `npm run check` fails if this line
-- goes missing.
-- Rollback for 0068: invitations and the team-role label go away; memberships themselves stay.
begin;

drop function if exists workspace_members(uuid);
drop function if exists accept_workspace_invite(uuid);
drop table if exists workspace_invites;
alter table memberships drop constraint if exists memberships_team_role_check;
alter table memberships drop column if exists team_role;

commit;
