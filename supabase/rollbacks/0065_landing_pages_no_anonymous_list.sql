-- Undo 0065: the anonymous key may read landing_pages again. That is the state 0043 left behind,
-- and it means any holder of the publishable key can list every tenant's pages.
begin;
drop policy if exists landing_pages_public_read on landing_pages;
create policy landing_pages_public_read on landing_pages for select to anon using (true);
commit;
