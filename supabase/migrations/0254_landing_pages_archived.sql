-- 0254: أرشفة صفحات اللاندنج — العمود + الفهارس
-- قرارات صاحب المنتج (١ يناير ٠٢:٣٦):
--   ١) الفهرسين الفريدين على الـslug يبقوا WHERE archived_at is null → الأرشفة تحرّر الرابط.
--   ٢) الرجوع من الأرشيف لو الـslug متاخد: يرجّع المحتوى ويسيب الـslug فاضي (الدالة في 0255).
--   ٣) الفلترة في الكود (`archived_at is null`)، والـRLS زي ما هي.

begin;

alter table public.landing_pages
  add column if not exists archived_at timestamptz null;

-- الفهرسين الفريدين: شرط الفهرس الجزئي مبيتعدّلش، لازم drop + create
drop index if exists public.landing_pages_slug_uniq;

create unique index landing_pages_slug_uniq
  on public.landing_pages (lower(btrim((body ->> 'slug'))))
  where (body ->> 'slug') is not null
    and archived_at is null;

drop index if exists public.landing_pages_slug_global_uniq;

create unique index landing_pages_slug_global_uniq
  on public.landing_pages (slug)
  where slug is not null
    and archived_at is null;

-- قايمة الصفحات الحيّة
create index if not exists landing_pages_live_idx
  on public.landing_pages (workspace_id, created_at desc)
  where archived_at is null;

-- قايمة الأرشيف
create index if not exists landing_pages_archived_idx
  on public.landing_pages (workspace_id, archived_at desc)
  where archived_at is not null;

commit;
