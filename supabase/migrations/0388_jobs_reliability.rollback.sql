-- رجوع ميجريشن تحمّل الطابور — بلا transaction: اللي بيشغّله بيلفّه.
drop function if exists public.job_requeue_dead(uuid);
drop function if exists public.job_next_fair(integer, integer);
drop index if exists public.jobs_dead_idx;
alter table public.jobs drop constraint if exists jobs_dead_reason_check;
alter table public.jobs drop column if exists replays;
alter table public.jobs drop column if exists dead_at;
alter table public.jobs drop column if exists dead_detail;
alter table public.jobs drop column if exists dead_reason;
-- الصفوف الميتة بترجع `failed` قبل القيد القديم: القيد القديم مايعرفش `dead`، فإعادته على صفوف
-- ميتة بتفشل — والرجوع لازم يعدّي على قاعدة فيها DLQ.
update public.jobs set status = 'failed' where status = 'dead';

alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs add constraint jobs_status_check check (status in ('queued', 'running', 'done', 'failed', 'canceled'));
