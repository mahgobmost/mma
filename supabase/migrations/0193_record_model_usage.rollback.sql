-- Rollback of 0193. The function only added numbers to rows that existed before it; dropping it stops the
-- counting without touching a single stored value.
begin;
drop function if exists public.record_model_usage(uuid, uuid, uuid, text, int, int, numeric);
commit;
