-- 0256 rollback

begin;

drop function if exists public.unarchive_landing_page(uuid);

commit;
