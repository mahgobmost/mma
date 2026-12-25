-- A landing page is a public page: the URL a customer opens has to read it without a session.
begin;
drop policy if exists landing_pages_public_read on landing_pages;
create policy landing_pages_public_read on landing_pages for select to anon using (true);
commit;
