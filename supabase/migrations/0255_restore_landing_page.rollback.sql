-- 0255 rollback

begin;

drop function if exists public.restore_landing_page(uuid, uuid);

commit;
