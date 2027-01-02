-- تنبيهات المنصة: جدول منفصل، بلا مساحة.
--
-- ليه مش `notifications`: الجدول ده للمستخدم — `workspace_id` و`organization_id` فيه NOT NULL، و`event`
-- قايمة مقفولة (run_failed · qa_failed · …). تنبيه المنصة (حد الاستخدام، نسخة قديمة، فحص سكيما واقع)
-- مالوش مساحة، ومش حدث لمستخدم. الخلط بينهم هو أصل العيب، مش حلّه.
--
-- **التكرار بيتجمّع مش بيتكرر:** مفتاح واحد مفتوح بس لكل `key` (فهرس فريد جزئي على `status='open'`).
-- نفس التنبيه لما يتكرر بيزوّد `count` وبيحدّث `last_seen_at` — فـ٤٠ مرة تبان «٤٠ مرة» مش ٤٠ صف.
begin;

create table if not exists public.ops_alerts (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  severity text not null check (severity in ('critical', 'warning', 'info')),
  title text not null,
  action text not null,
  metrics jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'ack', 'closed')),
  count integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- مفتاح واحد مفتوح: التكرار بيزوّد العدّاد، مش بيفتح صف.
create unique index if not exists ops_alerts_one_open_per_key
  on public.ops_alerts (key) where status = 'open';

create index if not exists ops_alerts_open_idx
  on public.ops_alerts (status, last_seen_at desc);

alter table public.ops_alerts enable row level security;

-- مفيش سياسة كتابة: الجدول بيتكتب من الدالة (service_role) بس، والتطبيق مالوش insert/update/delete.
--
-- **القراءة لأدمن المنصة بس — ولازم تبقى موجودة.** RLS مفعّل بلا سياسة قراءة معناه صفر صف بلا خطأ:
-- الراوت بيسأل بتوكن المستخدم، فيرجع `open: []` والشاشة تقول «مفيش تنبيه مفتوح» وهي مش عارفة حاجة.
-- الطمأنينة الكدبة دي أسوأ من الشاشة اللي بتقول «مش قادر أقرا». الشرط هنا نفس شرط الراوت بالظبط
-- (`is_platform_admin()`)، فالاتنين مايقدروش يختلفوا.
drop policy if exists ops_alerts_read_admin on public.ops_alerts;
create policy ops_alerts_read_admin on public.ops_alerts
  for select to authenticated
  using (public.is_platform_admin());

/**
 * رفع تنبيه: بيفتح صف لو مفيش مفتوح، وبيزوّد العدّاد لو موجود.
 *
 * `metrics` بيتخزّن كـjsonb عشان التنبيه يفضل مفهوم بعد أسبوع: الرقم اللي ولّده وقتها محفوظ معاه، مش
 * مستنتج من حالة تانية خالص.
 */
create or replace function public.ops_alert_raise(
  p_key text,
  p_severity text,
  p_title text,
  p_action text,
  p_metrics jsonb default '{}'::jsonb
)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_row public.ops_alerts;
begin
  if p_key is null or btrim(p_key) = '' then
    raise exception 'ops_alert_raise: key مطلوب' using errcode = '22023';
  end if;
  if p_severity is null or p_severity not in ('critical', 'warning', 'info') then
    raise exception 'ops_alert_raise: severity لازم critical أو warning أو info' using errcode = '22023';
  end if;

  insert into public.ops_alerts (key, severity, title, action, metrics)
  values (left(btrim(p_key), 80), p_severity, left(coalesce(p_title, ''), 300), left(coalesce(p_action, ''), 500), coalesce(p_metrics, '{}'::jsonb))
  on conflict (key) where status = 'open' do update
    set count = public.ops_alerts.count + 1,
        last_seen_at = now(),
        severity = excluded.severity,
        title = excluded.title,
        action = excluded.action,
        metrics = excluded.metrics
  returning * into v_row;

  return json_build_object('id', v_row.id, 'key', v_row.key, 'count', v_row.count, 'severity', v_row.severity);
end;
$function$;

revoke all on function public.ops_alert_raise(text, text, text, text, jsonb) from public;
grant execute on function public.ops_alert_raise(text, text, text, text, jsonb) to anon, authenticated, service_role;

commit;
