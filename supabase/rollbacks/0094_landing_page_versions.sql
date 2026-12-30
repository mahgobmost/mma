-- Rollback for 0094: drop the trigger, its function and the table it fills.
--
-- Nothing on `landing_pages` is touched, so the pages themselves are exactly as they were; what is lost
-- is the history this migration started keeping.
begin;

drop trigger if exists landing_pages_versioned on landing_pages;
drop function if exists record_landing_page_version();
drop table if exists landing_page_versions;

commit;
