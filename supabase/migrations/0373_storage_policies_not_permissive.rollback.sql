-- رجوع: إعادة السياسات زي ما كانت في `0058`. **متستخدمهوش** إلا لو حاجة كانت بتعتمد عليها فعلًا —
-- السياسة دي بتفتح كل الـbuckets التانية لـanon.
create policy exports_deny_anon on storage.objects
  for all to anon
  using (bucket_id <> 'exports')
  with check (bucket_id <> 'exports');
create policy exports_deny_authenticated on storage.objects
  for all to authenticated
  using (bucket_id <> 'exports')
  with check (bucket_id <> 'exports');
