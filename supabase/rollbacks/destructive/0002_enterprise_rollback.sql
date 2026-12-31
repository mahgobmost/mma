-- DESTRUCTIVE: drops organization_flags · feature_flags · role_permissions (46 rows) · permissions · roles · brand_brain_field_defs (96 rows) · brand_brain_sections · org_members · organizations. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- destructive: removes the organization layer and every organization_id column
drop policy if exists bb_defs_read on brand_brain_field_defs;
drop policy if exists bb_sections_read on brand_brain_sections;
drop policy if exists org_flags_write on organization_flags;
drop policy if exists org_flags_read on organization_flags;
drop policy if exists flags_read on feature_flags;
drop policy if exists role_perms_read on role_permissions;
drop policy if exists perms_read on permissions;
drop policy if exists roles_read on roles;
drop policy if exists org_members_write on org_members;
drop policy if exists org_members_select on org_members;
drop policy if exists org_update on organizations;
drop policy if exists org_select on organizations;

alter table approvals drop column if exists organization_id;
alter table brand_brain_conflicts drop column if exists organization_id;
alter table brand_brain_versions drop column if exists organization_id;
alter table brand_brain_fields drop column if exists organization_id;
alter table project_files drop column if exists organization_id;
alter table projects drop column if exists organization_id;
alter table clients drop column if exists organization_id;
alter table settings drop column if exists organization_id;
alter table memberships drop column if exists organization_id;
alter table workspaces drop column if exists organization_id;
alter table audit_log drop column if exists organization_id;

drop table if exists organization_flags;
drop table if exists feature_flags;
drop table if exists role_permissions;
drop table if exists permissions;
drop table if exists roles;
drop table if exists brand_brain_field_defs;
drop table if exists brand_brain_sections;
drop table if exists org_members;
drop table if exists organizations;

drop function if exists has_permission(uuid, text);
drop function if exists is_org_member(uuid);
