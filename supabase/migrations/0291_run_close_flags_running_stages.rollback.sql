-- 0291 rollback: يشيل الـtrigger والدالة. المراحل اللي اتقفلت بيه بتفضل flagged (مفيش رجوع تلقائي).
begin;

drop trigger if exists runs_close_flags_running_stages on public.runs;
drop function if exists public.flag_running_stages_on_run_close();

commit;
