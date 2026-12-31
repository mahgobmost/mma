-- DESTRUCTIVE: drops audit_log which holds real rows. Not for routine rollback. Requires a backup and an explicit decision.
--
-- It lives in `destructive/` on purpose: the folder is the warning. `scripts/rollback-guard.mjs`
-- refuses to run it without --i-know-this-deletes-data, and `npm run check` fails if this line
-- goes missing.
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists handle_new_user();
drop function if exists bb_write(uuid,text,text,text,jsonb,claim_tag,text,confidence_level,text,text);
drop table if exists audit_log, approvals, brand_brain_conflicts, brand_brain_versions, brand_brain_fields, project_files, projects, clients, settings, memberships, workspaces cascade;
drop function if exists is_workspace_editor(uuid);
drop function if exists is_workspace_member(uuid);
drop function if exists forbid_audit_mutation();
drop function if exists forbid_history_mutation();
drop type if exists approval_type, approval_status, project_status, member_role, confidence_level, claim_tag;
