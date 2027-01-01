-- 0254 rollback: رجوع أرشفة الصفحات

begin;

drop index if exists public.landing_pages_archived_idx;
drop index if exists public.landing_pages_live_idx;

drop index if exists public.landing_pages_slug_uniq;

create unique index landing_pages_slug_uniq
  on public.landing_pages (lower(btrim((body ->> 'slug'))))
  where (body ->> 'slug') is not null;

drop index if exists public.landing_pages_slug_global_uniq;

create unique index landing_pages_slug_global_uniq
  on public.landing_pages (slug)
  where slug is not null;

alter table public.landing_pages drop column if exists archived_at;

commit;
