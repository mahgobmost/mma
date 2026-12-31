-- One role system, and it is `member_role`: owner · editor · viewer.
--
-- The project carried two: `org_members.role_key` with ten agency roles, and `memberships.team_role`
-- with two words («manager», «updater») that no enum ever held — so an invitation with «مدير» was
-- refused by a check constraint while the permissions table answered questions about the other column.
-- The invitation screen, the members card and the permission hook all read `memberships.role` now.
--
-- The rows are converted first, and nobody loses a capability they had: a manager managed everything, so
-- a manager becomes an owner; an updater moved orders, which is writing, so an updater becomes an editor.
-- The old column is dropped afterwards — a column nobody reads is a column the next screen will read.

update public.memberships
   set role = case
     when team_role = 'manager' then 'owner'::public.member_role
     when team_role = 'updater' then 'editor'::public.member_role
     else role
   end
 where team_role is not null;

-- What was converted, for the record the operator asked for.
do $$
declare managers int; updaters int;
begin
  select count(*) into managers from public.memberships where team_role = 'manager';
  select count(*) into updaters from public.memberships where team_role = 'updater';
  raise notice 'converted: % manager→owner, % updater→editor', managers, updaters;
end $$;

alter table public.memberships drop constraint if exists memberships_team_role_check;
alter table public.memberships drop column if exists team_role;

-- An invitation grants the same three roles, and nothing else.
alter table public.workspace_invites drop constraint if exists workspace_invites_team_role_check;
alter table public.workspace_invites drop column if exists team_role;
