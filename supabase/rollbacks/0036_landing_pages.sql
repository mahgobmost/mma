-- rollback 0036_landing_pages — removes only what 0036 created.
begin;
drop policy if exists landing_pages_all on landing_pages;
drop table if exists landing_pages;
commit;
