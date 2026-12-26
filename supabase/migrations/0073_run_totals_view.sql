-- The numbers on the run screen, counted by the database.
--
-- A list of runs that adds up tokens and stages in the browser is a list whose numbers can disagree
-- with the rows it is showing. This view is the one place the totals are computed: every figure the
-- screen prints comes from here or from the stage row itself.
--
-- It also gives a parked stage a way back: `needs_user → pending` lets the screen put the stage back
-- in the queue, and the normal run path picks it up in its own order.
begin;

create or replace view run_totals as
select
  r.id as run_id,
  r.workspace_id,
  r.organization_id,
  r.status,
  r.started_at,
  r.finished_at,
  count(s.id) as stages_total,
  count(*) filter (where s.status = 'done') as stages_done,
  count(*) filter (where s.status = 'flagged') as stages_flagged,
  count(*) filter (where s.status = 'needs_user') as stages_needs_user,
  count(*) filter (where s.status = 'rejected') as stages_rejected,
  count(*) filter (where s.status = 'pending') as stages_pending,
  coalesce(sum(s.tokens_in), 0) as tokens_in,
  coalesce(sum(s.tokens_out), 0) as tokens_out
from runs r
left join run_stages s on s.run_id = r.id
group by r.id, r.workspace_id, r.organization_id, r.status, r.started_at, r.finished_at;

alter view run_totals set (security_invoker = true);

create or replace function guard_run_stage_transition() returns trigger language plpgsql as $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'pending'    and new.status in ('running','stale')) or
      (old.status = 'running'    and new.status in ('done','rejected','flagged')) or
      (old.status = 'done'       and new.status in ('stale','rejected')) or
      (old.status = 'rejected'   and new.status in ('running','needs_user')) or
      (old.status = 'flagged'    and new.status = 'running') or
      (old.status = 'needs_user' and new.status in ('running','pending')) or
      (old.status = 'stale'      and new.status = 'running')
    ) then
      raise exception 'invalid_stage_transition:%->%', old.status, new.status;
    end if;
  end if;
  if new.status = 'running' then
    new.started_at := coalesce(new.started_at, now());
    new.rounds := least(old.rounds + 1, 2);
  end if;
  if new.status in ('done','rejected','flagged','needs_user') then
    new.finished_at := coalesce(new.finished_at, now());
  end if;
  new.updated_at := now();
  return new;
end $$;

commit;
