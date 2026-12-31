-- A run that nobody is driving ends in `failed` with a reason, not in `running` for ever.
--
-- Runs advance one stage per browser request. When the tab closes mid-run, the row stays `running` and
-- the desk shows work that is "in progress" with nobody in front of it — nine of them at last count. This
-- column is where the reason goes, and this function is what closes them: a run with no stage activity
-- for the given window is failed, with the stage it stopped on named in the reason.

alter table public.runs add column if not exists last_error text;

create or replace function public.fail_abandoned_runs(p_minutes int default 30)
returns int
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  n int := 0;
begin
  with stale as (
    select r.id,
           (select s.stage_no from public.run_stages s
             where s.run_id = r.id and s.status in ('pending', 'running')
             order by s.stage_no limit 1) as stuck_stage
      from public.runs r
     where r.deleted_at is null
       and r.status in ('running', 'stalled')
       and coalesce(r.started_at, r.created_at) < now() - make_interval(mins => p_minutes)
       -- no stage moved inside the window either
       and not exists (
         select 1 from public.run_stages s
          where s.run_id = r.id
            and coalesce(s.started_at, s.finished_at) > now() - make_interval(mins => p_minutes)
       )
  )
  update public.runs r
     set status = 'failed',
         finished_at = now(),
         updated_at = now(),
         last_error = case
           when stale.stuck_stage is null then 'الرن وقف من غير ما حد يكمّله — مفيش مرحلة اتقدّمت.'
           else 'الرن وقف عند المرحلة ' || stale.stuck_stage || ' من غير ما حد يكمّله.'
         end
    from stale
   where r.id = stale.id;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.fail_abandoned_runs(int) from public;
grant execute on function public.fail_abandoned_runs(int) to service_role;
