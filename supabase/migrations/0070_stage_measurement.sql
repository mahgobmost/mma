-- A stage that fails must leave behind enough to explain itself, and must not stop the run.
--
-- What the 20-stage run showed: stage 13 was rejected twice, the chain stopped dead for the
-- fourteen stages after it, and the row kept no reason, no timestamps and no token counts — the
-- only trace was in `stage_calls`. Three fixes, all additive:
--
--   1. `needs_user` becomes a stage status: a stage that failed its contract twice is parked for a
--      person and the chain continues, instead of freezing every stage behind it;
--   2. the stage keeps its own `started_at` / `finished_at` / `tokens_in` / `tokens_out`, so the
--      numbers on the screen come from the row and not from a join over calls;
--   3. `last_error` keeps the reason the stage was rejected, in the words the contract used.
begin;

alter type run_stage_status add value if not exists 'needs_user';

alter table run_stages add column if not exists last_error text;
alter table run_stages add column if not exists tokens_in int;
alter table run_stages add column if not exists tokens_out int;
alter table run_stages add column if not exists judge jsonb;

commit;
