-- DESTRUCTIVE: drops landing_page_versions which holds real rows. Not for routine rollback. Requires a backup and an explicit decision.
--
-- It lives in `destructive/` on purpose: the folder is the warning. `scripts/rollback-guard.mjs`
-- refuses to run it without --i-know-this-deletes-data, and `npm run check` fails if this line
-- goes missing.
-- Rollback for 0094: drop the trigger, its function and the table it fills.
--
-- Nothing on `landing_pages` is touched, so the pages themselves are exactly as they were; what is lost
-- is the history this migration started keeping.
begin;

drop trigger if exists landing_pages_versioned on landing_pages;
drop function if exists record_landing_page_version();
drop table if exists landing_page_versions;

commit;
