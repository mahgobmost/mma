begin;
drop index if exists public.jobs_dedupe_key_uidx;
alter table public.jobs drop column if exists dedupe_key;
commit;
