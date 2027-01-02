-- 0421 (رجوع) — السياسة المقيدة تتشال (يرجع السماح بالتزوير). للطوارئ بس.
begin;
drop policy if exists error_events_user_ref_is_caller on public.error_events;
commit;
