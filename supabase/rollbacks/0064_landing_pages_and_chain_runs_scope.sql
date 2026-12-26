-- Undo 0064. This restores the previous policies exactly, which means it re-opens the hole: any
-- signed-in person can read, edit and delete every tenant's landing pages and chain runs. It exists
-- because a rollback must be honest about what it puts back, not because it is a safe thing to run.
begin;
drop policy if exists landing_pages_public_read on landing_pages;
drop policy if exists landing_pages_member_read on landing_pages;
drop policy if exists landing_pages_member_insert on landing_pages;
drop policy if exists landing_pages_member_update on landing_pages;
drop policy if exists landing_pages_member_delete on landing_pages;
create policy landing_pages_all on landing_pages for all using (true) with check (true);
create policy landing_pages_public_read on landing_pages for select to anon using (true);
drop policy if exists chain_runs_member_read on chain_runs;
drop policy if exists chain_runs_member_insert on chain_runs;
drop policy if exists chain_runs_member_update on chain_runs;
drop policy if exists chain_runs_member_delete on chain_runs;
create policy chain_runs_all on chain_runs for all using (true) with check (true);
commit;
