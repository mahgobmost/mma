-- طابور بيتحمّل: DLQ بسبب مصنّف وإعادة محدودة، وعدالة بين المساحات بحارس تجويع.
-- (بلا رقم — الباني بيخصصه.)
--
-- اللي كان: `afterFailure` بيحوّل الصف `failed` وبس — مفيش سبب مصنّف، مفيش مسار إعادة، ونوع مفيش له
-- handler بياخد ٣ محاولات على الفاضي. والاختيار `priority, created_at` بيخدم متجر عنده ٣٠ شغلانة قبل
-- ما متجر تاني ياخد واحدة (القياس في lib/jobs/reliability.test.ts).
begin;

-- ١) حالة `dead` والسبب المصنّف
alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs add constraint jobs_status_check
  check (status in ('queued', 'running', 'done', 'failed', 'canceled', 'dead'));

alter table public.jobs add column if not exists dead_reason text;
alter table public.jobs add column if not exists dead_detail text;
alter table public.jobs add column if not exists dead_at timestamptz;
alter table public.jobs add column if not exists replays integer not null default 0;

alter table public.jobs drop constraint if exists jobs_dead_reason_check;
alter table public.jobs add constraint jobs_dead_reason_check
  check (dead_reason is null or dead_reason in ('attempts_exhausted', 'no_handler', 'payload_invalid', 'replay_limit'));

create index if not exists jobs_dead_idx on public.jobs (dead_at desc) where status = 'dead';

-- ٢) الاختيار العادل
--
-- «أقل مساحة اشتغلت أولًا»، وجوّه المساحة الأولوية ثم الأقدم. وفوقهم حارس التجويع: مساحة أقدم شغلانة
-- عندها عدّت ١٠ دقايق بتقفز الطابور — لأن أقل-خدمة لوحده بيجمّد مساحة صغيرة للأبد لو الكبيرة عندها
-- شغل باستمرار (عدد اللي اشتغل للكبيرة بيكبر، بس الصغيرة مابتوصلش للدور).
create or replace function public.job_next_fair(
  p_window_minutes integer default 15,
  p_limit integer default 50
)
returns setof public.jobs
language sql
stable
security definer
set search_path = public
as $$
  with served as (
    select j.workspace_id, count(*)::int as ran
      from public.jobs j
     where j.status in ('done', 'running')
       and coalesce(j.finished_at, j.started_at) >= now() - make_interval(mins => greatest(coalesce(p_window_minutes, 15), 1))
     group by j.workspace_id
  ), waiting as (
    select j.workspace_id, min(j.created_at) as oldest
      from public.jobs j
     where j.status = 'queued' and j.run_after <= now()
     group by j.workspace_id
  )
  select j.*
    from public.jobs j
    left join served s on s.workspace_id = j.workspace_id
    left join waiting w on w.workspace_id = j.workspace_id
   where j.status = 'queued'
     and j.run_after <= now()
   order by ((now() - w.oldest) >= interval '10 minutes') desc,
            coalesce(s.ran, 0) asc,
            j.priority asc,
            j.created_at asc
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;

-- ٣) إعادة من الـDLQ — بسقف
--
-- الإعادة بترجّع الشغلانة `queued` بمحاولات صفر وبعدّاد `replays`. السقف (٣) بيمنع حلقة بشكل جديد:
-- شغلانة بتفشل وبتتعاد للأبد هي شغلانة بتاكل دورة كل كرون.
create or replace function public.job_requeue_dead(p_job uuid)
returns setof public.jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  j record;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found then
    raise exception 'job_not_found';
  end if;
  if j.status <> 'dead' then
    raise exception 'job_not_dead';
  end if;
  if not public.is_workspace_member(j.workspace_id) then
    raise exception 'not_your_job';
  end if;
  if coalesce(j.replays, 0) >= 3 then
    raise exception 'replay_limit';
  end if;

  update public.jobs
     set status = 'queued',
         attempts = 0,
         run_after = now(),
         replays = coalesce(replays, 0) + 1,
         dead_reason = null,
         dead_detail = null,
         dead_at = null,
         finished_at = null,
         last_error = null,
         updated_at = now()
   where id = p_job;

  return query select * from public.jobs where id = p_job;
end
$$;

revoke all on function public.job_next_fair(integer, integer) from public, anon;
revoke all on function public.job_requeue_dead(uuid) from public, anon;
grant execute on function public.job_next_fair(integer, integer) to authenticated, service_role;
grant execute on function public.job_requeue_dead(uuid) to authenticated, service_role;

commit;
