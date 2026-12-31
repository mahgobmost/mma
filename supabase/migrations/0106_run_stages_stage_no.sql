-- A run could not start at all: the stage number was capped at 27.
--
-- `0025_offer_architect.sql` wrote `check (stage_no between 1 and 27)` when the pipeline had 27 stages
-- and one agent per stage. The run route then began writing `stage_no = agent.order_no`, and any agent
-- ordered outside that window made the whole insert fail — the merchant saw
-- «new row for relation "run_stages" violates check constraint "run_stages_stage_no_check"» and no run.
--
-- The floor is the rule that matters: a stage is numbered from one. The ceiling was never a fact about
-- the data, only a snapshot of how many agents existed on the day it was written, so it goes.
begin;

alter table run_stages drop constraint if exists run_stages_stage_no_check;
alter table run_stages add constraint run_stages_stage_no_check check (stage_no >= 1);

commit;
