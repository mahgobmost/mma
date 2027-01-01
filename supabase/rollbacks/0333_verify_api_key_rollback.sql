-- Rollback for 0330. The runner opens the transaction; this file must not open or close one.
drop function if exists public.verify_api_key(text, uuid);
