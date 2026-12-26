-- Where a merchant's own photos live.
--
-- Public read: a landing page is a public page, and its images have to load for anyone who opens it.
-- Write is authenticated only, and the first path segment is the workspace id, so one merchant cannot
-- overwrite another's file by guessing a name.
begin;

insert into storage.buckets (id, name, public)
values ('landing-media', 'landing-media', true)
on conflict (id) do update set public = true;

drop policy if exists "landing media read" on storage.objects;
create policy "landing media read" on storage.objects
  for select using (bucket_id = 'landing-media');

drop policy if exists "landing media write" on storage.objects;
create policy "landing media write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'landing-media' and (storage.foldername(name))[1] = (select workspace_id::text from memberships where user_id = auth.uid() and deleted_at is null limit 1));

commit;
