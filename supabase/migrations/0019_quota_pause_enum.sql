-- 0019_quota_pause_enum — a run state for "the daily model allowance is spent".
--
-- Why a state and not a failure: when Workers AI answered 4006 the stage was recorded
-- `rejected`, so the work before it looked broken. Nothing was wrong with the output —
-- there was no output, and the allowance returns at a known time. The run now says so,
-- the stage stays where it was, and pressing "next" after the reset continues from there.
--
-- The enum value lives in its own file because PostgreSQL will not let one transaction
-- use a value it just added; 0020 replaces the transition guard that references it.
--
-- Rollback: supabase/rollbacks/0019_quota_pause.sql

alter type run_status add value if not exists 'paused_quota';
