-- Rollback for 0191_organization_usage.sql.
--
-- Drops the function and the trigger. It does not drop the table: the numbers in it were copied from
-- `organization_settings`, which still holds them, and dropping a table on the way back is how a rollback
-- turns into a data loss. Re-applying the migration finds the rows already there (`on conflict do nothing`).
drop trigger if exists organizations_default_usage on public.organizations;
drop function if exists public.default_org_usage();
drop function if exists public.organization_quota_left(uuid);

notify pgrst, 'reload schema';
