-- سياسات `storage.objects` اللي كانت بتفتح buckets تانية بدل ما تقفل `exports`.
--
-- `0058` كتبت `create policy exports_deny_anon … for all to anon using (bucket_id <> 'exports')`.
-- السياسة دي **permissive**: في RLS معناها «اسمح لـanon بكل العمليات على كل صف بشرط bucket_id <> 'exports'»
-- — يعني منحت anon الكتابة والمسح على `landing-media` (صور المنتجات) وكل bucket تاني. الاسم بيقول
-- «امنع» والشرط بيقول «اسمح لكل حاجة ما عدا واحد».
--
-- الحل: تتشال. RLS على `storage.objects` افتراضيًا بيمنع، والوصول بيتحكم فيه بعلم الـbucket
-- (`public` للقراية) وبسياسات مكتوبة بالاسم لصاحب الصف.
drop policy if exists exports_deny_anon on storage.objects;
drop policy if exists exports_deny_authenticated on storage.objects;
