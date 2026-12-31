-- 0090_stage_calls_rejected_outcome_rollback.sql
-- بيرجّع الـCHECK القديم (ok / parse_error / http_error) — يعني قيمة 'rejected' تبقى ممنوعة.
-- بيترفض لو فيه صفوف بـoutcome = 'rejected' (38 صف دلوقتي)، لأن الـconstraint هيفشل
-- والرولباك هيكسر الداتا. لازم تحدّد مصيرهم الأول. مفيش begin/commit هنا.
do $$
declare n int;
begin
  select count(*) into n from public.stage_calls where outcome = 'rejected';
  if n > 0 then
    raise exception 'REFUSED 0090 rollback: % صف بـoutcome = ''rejected'' — حوّلهم الأول أو متعملش الرولباك', n;
  end if;
end $$;

alter table public.stage_calls drop constraint if exists stage_calls_outcome_check;
alter table public.stage_calls add constraint stage_calls_outcome_check
  check (outcome in ('ok', 'parse_error', 'http_error'));
