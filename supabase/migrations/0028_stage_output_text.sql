-- 0028_stage_output_text — a finished stage keeps its analysis and its recommendations.
--
-- Why: `stage_outputs` stored the summary, the claims, the assumptions and the missing items,
-- and dropped `reasoning` and `recommendations`. The recommendations are where a stage puts
-- its channel and journey tags, and the reasoning is the part a reader needs to judge the
-- summary. Without them the report could only print twenty summaries, and the distribution
-- work never reached the database at all.
--
-- Both columns are nullable and nothing is backfilled: rows written before this migration
-- keep NULL and the report says so instead of pretending it read them.
--
-- Rollback: supabase/rollbacks/0028_stage_output_text.sql

begin;

alter table public.stage_outputs add column if not exists reasoning text;
alter table public.stage_outputs add column if not exists recommendations jsonb;

comment on column public.stage_outputs.reasoning is
  'The stage''s own analysis, verbatim. NULL on rows written before 0028.';
comment on column public.stage_outputs.recommendations is
  'The stage''s recommendations as a JSON array of strings; distribution lines carry [قناة: …] and [رحلة: …]. NULL on rows written before 0028.';

commit;
