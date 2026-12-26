-- Two tables were readable, writable and deletable by anyone who could reach the API.
--
-- `landing_pages` (0036) and `chain_runs` (0037) each got `for all using (true) with check (true)`,
-- which is not a policy: every signed-in person — and anyone holding the publishable key, which ships
-- in the browser — could list, edit and delete every tenant's landing pages and chain runs. 0043 then
-- added a public read for the anonymous visitor, which the public page route (`app/l/[id]/route.ts`)
-- genuinely needs.
--
-- Found by signing up a brand-new account and reading the tables with its own token: 35 landing pages
-- belonging to another workspace came back, and a no-op update on one of them answered 200.
--
-- What this does, in order:
--   1. drops the two open policies;
--   2. keeps the anonymous read of a landing page — a customer opening a link has no session;
--   3. gives every other operation the membership check the order table already uses (0061): a
--      workspace's own members read and write it, nobody else;
--   4. does the same for `chain_runs`, which had the same hole and no public reader at all;
--   5. prints what each table holds, so the state is read from the run instead of assumed.
begin;

drop policy if exists landing_pages_all on landing_pages;
drop policy if exists landing_pages_public_read on landing_pages;
create policy landing_pages_public_read on landing_pages for select to anon using (true);

drop policy if exists landing_pages_member_read on landing_pages;
create policy landing_pages_member_read on landing_pages for select to authenticated
  using (
    workspace_id is not null
    and exists (
      select 1 from memberships m
      where m.workspace_id = landing_pages.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists landing_pages_member_insert on landing_pages;
create policy landing_pages_member_insert on landing_pages for insert to authenticated
  with check (
    workspace_id is not null
    and exists (
      select 1 from memberships m
      where m.workspace_id = landing_pages.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists landing_pages_member_update on landing_pages;
create policy landing_pages_member_update on landing_pages for update to authenticated
  using (
    workspace_id is not null
    and exists (
      select 1 from memberships m
      where m.workspace_id = landing_pages.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  )
  with check (
    workspace_id is not null
    and exists (
      select 1 from memberships m
      where m.workspace_id = landing_pages.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists landing_pages_member_delete on landing_pages;
create policy landing_pages_member_delete on landing_pages for delete to authenticated
  using (
    workspace_id is not null
    and exists (
      select 1 from memberships m
      where m.workspace_id = landing_pages.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists chain_runs_all on chain_runs;

drop policy if exists chain_runs_member_read on chain_runs;
create policy chain_runs_member_read on chain_runs for select to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = chain_runs.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists chain_runs_member_insert on chain_runs;
create policy chain_runs_member_insert on chain_runs for insert to authenticated
  with check (
    exists (
      select 1 from memberships m
      where m.workspace_id = chain_runs.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists chain_runs_member_update on chain_runs;
create policy chain_runs_member_update on chain_runs for update to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = chain_runs.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  )
  with check (
    exists (
      select 1 from memberships m
      where m.workspace_id = chain_runs.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists chain_runs_member_delete on chain_runs;
create policy chain_runs_member_delete on chain_runs for delete to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = chain_runs.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

do $$
declare
  v_pages bigint;
  v_runs bigint;
  v_anon_policies bigint;
begin
  select count(*) into v_pages from landing_pages;
  select count(*) into v_runs from chain_runs;
  select count(*) into v_anon_policies from pg_policies
    where tablename = 'landing_pages' and policyname = 'landing_pages_public_read';
  raise notice 'scope closed: landing_pages=%, chain_runs=%, public_read_policy_present=%', v_pages, v_runs, v_anon_policies;
end $$;

commit;
