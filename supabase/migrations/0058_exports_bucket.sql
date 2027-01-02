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

-- **مفيش سياسة على `storage.objects` هنا، ومقصود.**
--
-- اللي كان مكتوب قبل كده: `create policy … for all to anon using (bucket_id <> 'exports')`. السياسة دي
-- **permissive** (مش restrictive)، فمعناها في RLS: «اسمح لـanon بكل العمليات على كل bucket ما عدا
-- exports» — يعني فتحت `landing-media` (صور المنتجات) للكتابة والمسح بالمفتاح العام. العكس بالظبط
-- اللي كانت بتقصده.
--
-- الصح: RLS على `storage.objects` افتراضيًا **بيمنع**، والوصول للـbuckets بيتحكم فيه بعلم الـbucket نفسه
-- (`public` للقراية) وبسياسات مكتوبة بالاسم. فالسكوت هنا هو الأمان، مش سهو.
drop policy if exists exports_deny_anon on storage.objects;
drop policy if exists exports_deny_authenticated on storage.objects;

commit;
