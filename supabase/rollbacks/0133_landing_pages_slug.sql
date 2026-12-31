drop trigger if exists landing_pages_slug_sync on public.landing_pages;
drop function if exists public.landing_pages_slug_sync();
drop index if exists public.landing_pages_slug_per_workspace;
-- العمود بيتشال بعد ما الرابط يترجع للجسم (الجسم أصلاً فيه الرابط، فالرجوع آمن).
alter table public.landing_pages drop column if exists slug;
