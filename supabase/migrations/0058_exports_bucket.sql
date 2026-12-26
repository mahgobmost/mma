-- A place for the export job to put a file.
--
-- The export job builds a snapshot of a project from rows that already exist. It needs somewhere to put
-- it, and the answer is the storage we already pay for. The bucket is private: nobody reads it by URL.
-- A link is a signed URL the server mints for one hour, so a leaked link stops working on its own.
--
-- No policy grants the anon or authenticated roles access to this bucket. The server writes with the
-- service key, which bypasses row-level security; a browser holding a user token cannot list or read
-- the bucket at all. Additive and idempotent.
begin;

insert into storage.buckets (id, name, public)
values ('exports', 'exports', false)
on conflict (id) do update set public = false;

-- Belt and braces: even if someone later grants a broad policy on storage.objects, this bucket's rows
-- stay closed to the browser roles.
drop policy if exists exports_deny_anon on storage.objects;
create policy exports_deny_anon on storage.objects
  for all to anon
  using (bucket_id <> 'exports')
  with check (bucket_id <> 'exports');

drop policy if exists exports_deny_authenticated on storage.objects;
create policy exports_deny_authenticated on storage.objects
  for all to authenticated
  using (bucket_id <> 'exports')
  with check (bucket_id <> 'exports');

commit;
