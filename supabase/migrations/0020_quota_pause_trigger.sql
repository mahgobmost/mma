-- 0020_quota_pause_trigger — the transitions that make the pause usable.
--
-- Three things the old guard refused:
--   * a running run pausing on the daily cap, and resuming from the same point;
--   * a run that finished being reopened when one of its stages is re-run, and going
--     `failed` if that re-run fails — a finished run must not hold a rejected stage;
--   * a paused-on-quota run resuming straight back to running.
--
-- Also: a stage that stops on the daily cap goes back to `pending` instead of `rejected`,
-- so "the allowance ran out" never looks like "the output was bad".
--
-- Rollback: supabase/rollbacks/0019_quota_pause.sql

create or replace function guard_run_transition() returns trigger language plpgsql as $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'queued'          and new.status in ('running','canceled','failed')) or
      (old.status = 'running'         and new.status in ('paused_approval','paused_quota','done','failed','canceled')) or
      (old.status = 'paused_approval' and new.status in ('running','paused_quota','canceled','failed')) or
      (old.status = 'paused_quota'    and new.status in ('running','canceled','failed')) or
      (old.status = 'done'            and new.status in ('running','failed')) or
      (old.status in ('failed','canceled') and new.status = 'queued')
    ) then
      raise exception 'invalid_run_transition:%->%', old.status, new.status;
    end if;
  end if;
  if new.status = 'running' and new.started_at is null then new.started_at := now(); end if;
  if new.status in ('done','failed','canceled') then new.finished_at := coalesce(new.finished_at, now()); end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function guard_run_stage_transition() returns trigger language plpgsql as $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'pending'  and new.status in ('running','stale')) or
      (old.status = 'running'  and new.status in ('done','rejected','flagged','pending')) or
      (old.status = 'done'     and new.status in ('stale','rejected')) or
      (old.status in ('rejected','flagged','stale') and new.status = 'running')
    ) then
      raise exception 'invalid_stage_transition:%->%', old.status, new.status;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
