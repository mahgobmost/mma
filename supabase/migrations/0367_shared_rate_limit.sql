-- 0367: حد المعدل المشترك بين isolates.
--
-- الحد اللي كان في `lib/gateway/rate-limit.ts` عايش في ذاكرة الـisolate: كل نسخة من الـWorker عندها
-- عدّادها، والـWorker بيتنسخ على نسخ كتير، فمهاجم بـ٥٠ اتصال بياخد ٥٠ نافذة. الجدول ده بيحوّل العدّاد
-- لحاجة واحدة يشوفها الكل، والدالة بتعمله في عملية واحدة (upsert ذرّي) عشان طلبين متزامنين مايضيعوش.
--
-- اللي بيمسّ الجدول: الدالة وحدها (security definer). مفيش سياسة RLS ومفيش صلاحية لـanon عليه،
-- فمفيش حد يقدر يقرا أو يكتب العدادات من برّه — بس ينادي الدالة.
begin;

create table if not exists public.rate_limits (
  bucket text primary key,
  hits integer not null default 0,
  window_start timestamptz not null default now()
);

alter table public.rate_limits enable row level security;

create index if not exists rate_limits_window_start_idx on public.rate_limits (window_start);

/**
 * طلب واحد على دلو واحد.
 *
 * `p_bucket` هو المسار + هوية المتصل (`POST /api/store/order:ip:1.2.3.4`)، فدلو شخص مايستهلكش دلو غيره.
 * النافذة ثابتة وبتتفتح من أول طلب فيها — نفس سلوك الحد المحلي، عشان الرد مايتغيّرش في شكله.
 */
create or replace function public.rate_limit_take(p_bucket text, p_limit integer, p_window_seconds integer)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_now    timestamptz := now();
  v_window interval    := make_interval(secs => greatest(coalesce(p_window_seconds, 60), 1));
  v_limit  integer     := greatest(coalesce(p_limit, 1), 1);
  v_row    public.rate_limits;
begin
  if p_bucket is null or btrim(p_bucket) = '' then
    raise exception 'rate_limit_take: bucket مطلوب' using errcode = '22023';
  end if;

  insert into public.rate_limits (bucket, hits, window_start)
  values (left(p_bucket, 200), 1, v_now)
  on conflict (bucket) do update
    set hits = case
                 when public.rate_limits.window_start <= v_now - v_window then 1
                 else public.rate_limits.hits + 1
               end,
        window_start = case
                         when public.rate_limits.window_start <= v_now - v_window then v_now
                         else public.rate_limits.window_start
                       end
  returning * into v_row;

  return json_build_object(
    'allowed', v_row.hits <= v_limit,
    'hits', v_row.hits,
    'limit', v_limit,
    'retry_after', case
                     when v_row.hits <= v_limit then 0
                     else greatest(1, ceil(extract(epoch from (v_row.window_start + v_window - v_now))))::integer
                   end
  );
end;
$function$;

revoke all on function public.rate_limit_take(text, integer, integer) from public;
grant execute on function public.rate_limit_take(text, integer, integer) to anon, authenticated, service_role;

commit;
