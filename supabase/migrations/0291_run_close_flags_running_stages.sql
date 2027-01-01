-- 0291_run_close_flags_running_stages — أول ما الرن يتقفل، أي مرحلة لسه running جواه تتقفل معاه.
--
-- Why: لقينا 6 مراحل `running` جوه رنات مقفولة (5 يتامى + واحدة في رن اتقفل يدويًا). المرحلة دي
-- بتظهر على شاشة المخرجات كأنها شغالة دلوقتي، والمستخدم يشوف «شغالة» في رن ميت. القاعدة نفسها
-- كانت بتسمح بالحالة دي، فالحل من القاعدة مش من الشاشة.
--
-- السلوك:
--   * لما runs.status يتحول لـ failed / canceled / done / stalled → كل مرحلة running جوه الرن ده
--     تتحول flagged، و last_error يتكتب فيه سبب الإقفال + حالة الرن.
--   * المراحل pending/done/stale ما بتتلمسش.
--   * paused_approval / paused_quota **مش** في القائمة عن قصد: الرن ممكن يرجع running، والمرحلة
--     لازم تفضل قادرة تكمل (guard_run_stage_transition بيسمح flagged→running، بس مفيش داعي نغيّرها).
--   * الإقفال بيعدي على guard_run_stage_transition (running→flagged مسموح) وبيسيبه يظبط finished_at.
--
-- الأمان: الدالة security definer عشان تقفل المراحل مهما كانت صلاحيات اللي بيقفل الرن. الوصول
-- محكوم بتحديث الرن نفسه (RLS على runs)، فمش حد يقدر يقفل مراحل رن مش بتاعه من غير ما يقفل الرن.
-- execute متشال من public (create or replace بيرجّع الافتراضي اللي فيه public).
--
-- Rollback: supabase/migrations/0291_run_close_flags_running_stages.rollback.sql

begin;

create or replace function public.flag_running_stages_on_run_close()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  update run_stages
     set status = 'flagged'::run_stage_status,
         last_error = coalesce(nullif(last_error,'') || ' | ','')
                      || 'الرن اتقفل (' || new.status::text || ') والمرحلة كانت لسه running — اتقفلت تلقائيًا مع الرن'
   where run_id = new.id
     and status = 'running'::run_stage_status;
  return null;
end
$fn$;

revoke all on function public.flag_running_stages_on_run_close() from public;

create trigger runs_close_flags_running_stages
after update of status on public.runs
for each row
when (new.status is distinct from old.status and new.status in ('failed','canceled','done','stalled'))
execute function public.flag_running_stages_on_run_close();

commit;
