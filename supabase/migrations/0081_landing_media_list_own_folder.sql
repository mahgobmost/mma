-- Listing the media bucket was open to anyone who could read storage.objects.
--
-- Public read of a known file is by design: a landing page is a public page, and the bucket is
-- public, so its objects load for any visitor through /object/public/ (that path does not consult
-- these policies). What is not by design is *listing* — an open select policy lets a client ask the
-- bucket what files exist and walk every workspace's folder. This narrows select to the caller's own
-- workspace folder, which is exactly what the editor's library needs: the library is read on the
-- server with the caller's own token, from the folder named by their membership.
begin;

drop policy if exists "landing media read" on storage.objects;

create policy "landing media read own folder" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'landing-media'
    and (storage.foldername(name))[1] = (
      select m.workspace_id::text from memberships m
      where m.user_id = auth.uid() and m.deleted_at is null
      limit 1
    )
  );

commit;
