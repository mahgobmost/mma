-- Rollback for 0190_org_members_sync.sql.
--
-- What it does not do: it does not delete the `org_members` rows the migration backfilled. Those rows are what
-- makes an invited member able to read their own organization, and removing them would put the product back in
-- the state the migration was written to end. It also leaves the `editor` and the two admin role rows in
-- `role_permissions`: a role with no permissions is harmless, a policy that reads it is not.
--
-- What it undoes is the writing: the trigger, its function, and the default-settings trigger.
drop trigger if exists memberships_sync_org_member on public.memberships;
drop function if exists public.sync_org_member();

drop trigger if exists organizations_default_settings on public.organizations;
drop function if exists public.default_org_settings();

notify pgrst, 'reload schema';

