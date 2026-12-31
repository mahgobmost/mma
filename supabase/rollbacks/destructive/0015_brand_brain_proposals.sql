-- DESTRUCTIVE: drops brand_brain_proposals (73 rows). A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Rollback for 0015_brand_brain_proposals.
-- Drops the proposals table, its guards and the approval functions. Nothing in
-- brand_brain_fields is touched: rows already approved stay where they are, because a
-- field the owner approved is the owner's data, not the migration's.

drop trigger if exists brand_brain_proposals_field_guard on brand_brain_proposals;
drop trigger if exists set_tenant_brand_brain_proposals on brand_brain_proposals;

drop function if exists approve_brand_brain_proposal(uuid, text);
drop function if exists reject_brand_brain_proposal(uuid, text);
drop function if exists guard_proposal_field();

drop table if exists brand_brain_proposals;
drop function if exists is_workspace_owner(uuid);
