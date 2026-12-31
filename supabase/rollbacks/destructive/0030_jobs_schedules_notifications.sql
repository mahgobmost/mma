-- DESTRUCTIVE: drops notifications which holds real rows. Not for routine rollback. Requires a backup and an explicit decision.
--
-- It lives in `destructive/` on purpose: the folder is the warning. `scripts/rollback-guard.mjs`
-- refuses to run it without --i-know-this-deletes-data, and `npm run check` fails if this line
-- goes missing.
-- Rollback for 0030. Drops only what 0030 created; nothing it did not create is touched.
begin;
drop policy if exists notifications_update on notifications;
drop policy if exists notifications_write on notifications;
drop policy if exists notifications_select on notifications;
drop policy if exists schedules_update on schedules;
drop policy if exists schedules_write on schedules;
drop policy if exists schedules_select on schedules;
drop policy if exists jobs_update on jobs;
drop policy if exists jobs_write on jobs;
drop policy if exists jobs_select on jobs;
drop table if exists notifications;
drop table if exists schedules;
drop table if exists jobs;
commit;
