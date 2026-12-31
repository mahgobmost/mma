-- Inviting a teammate must not depend on which version of the role check a workspace happens to carry.
--
-- The screen offers two roles — مدير (manager) and أوبريدر (updater) — and an invitation with «مدير» was
-- refused by `workspace_invites_team_role_check`. The two columns that name a role are re-stated here so
-- both values are accepted everywhere, and the default invitation is the lower one.

alter table public.workspace_invites drop constraint if exists workspace_invites_team_role_check;
alter table public.workspace_invites
  add constraint workspace_invites_team_role_check check (team_role in ('manager', 'updater'));
alter table public.workspace_invites alter column team_role set default 'updater';

alter table public.memberships drop constraint if exists memberships_team_role_check;
alter table public.memberships
  add constraint memberships_team_role_check check (team_role is null or team_role in ('manager', 'updater'));
