-- Rollback for 0490: the read function goes away; `verify_api_key` (0333) stays as it was.
drop function if exists public.api_v1_read(text, uuid, text, int);
