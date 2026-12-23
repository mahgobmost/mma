-- Rollback for 0019 + 0020.
--
-- The transition guard goes back to the 0008 rules. The `paused_quota` enum value cannot
-- be removed from a PostgreSQL enum without recreating the type and every column that
-- uses it, so it stays — unused and harmless. Any run left in `paused_quota` must be moved
-- back to `running` or `failed` before the old guard will accept further updates.

create or replace function guard_run_transition() returns trigger language plpgsql as $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'queued'          and new.status in ('running','canceled','failed')) or
      (old.status = 'running'         and new.status in ('paused_approval','done','failed','canceled')) or
      (old.status = 'paused_approval' and new.status in ('running','canceled','failed')) or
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
