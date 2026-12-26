-- A public page is one page, not a list of every merchant's pages.
--
-- 0043 let the anonymous key read `landing_pages` with no condition, because the customer opening a
-- link has no session. The effect was wider than the need: anyone holding the publishable key — which
-- ships in the browser — could list every tenant's pages, drafts included, with one request.
--
-- The reads that genuinely run without a session now go through `lib/landing/public-reader.ts`, which
-- reads one row by id on the server with the service key: `app/l/[id]/route.ts`, the order route, and
-- the editor preview. So the anonymous read has nothing left to serve.
--
-- This runs AFTER the deploy that introduced that reader. Applied before it, every published link
-- would answer 404 until the deploy landed.
begin;

drop policy if exists landing_pages_public_read on landing_pages;

do $$
declare
  v_anon bigint;
begin
  select count(*) into v_anon from pg_policies
    where tablename = 'landing_pages' and 'anon' = any(roles);
  raise notice 'anonymous landing_pages policies left: %', v_anon;
end $$;

commit;
