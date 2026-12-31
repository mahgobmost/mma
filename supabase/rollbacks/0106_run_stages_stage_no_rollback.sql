-- 0106_run_stages_stage_no_rollback.sql
-- بيرجّع السقف القديم: stage_no between 1 and 27.
-- بيترفض لو فيه صفوف بـstage_no > 27 (30 صف دلوقتي، أقصى رقم 103) — والرولباك ساعتها
-- هيمنع أي run جديد بأكثر من 27 مرحلة، وده بالظبط العيب اللي 0106 قفلته.
-- مفيش begin/commit هنا.
do $$
declare n int; m int;
begin
  select count(*), max(stage_no) into n, m from public.run_stages where stage_no > 27;
  if n > 0 then
    raise exception 'REFUSED 0106 rollback: % صف بـstage_no > 27 (أقصى رقم %) — الرولباك هيرجّع العيب', n, m;
  end if;
end $$;

alter table public.run_stages drop constraint if exists run_stages_stage_no_check;
alter table public.run_stages add constraint run_stages_stage_no_check check (stage_no between 1 and 27);
