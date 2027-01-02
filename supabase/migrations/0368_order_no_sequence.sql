-- ترقيم الأوردر مابيتصفّش على صف واحد.
--
-- العطل المقيس: `next_order_no` كانت `insert … on conflict (workspace_id) do update` على صف واحد في
-- `order_counters`. كل أوردرات المساحة بتتصفّ على نفس الصف، ودور التطبيق عليه `statement_timeout = 8s`.
-- الاختبار الحاسم: ١٠ جلسات متزامنة، كل واحدة ماسكة الصف ثانية، `statement_timeout = 8s` → **٢ من ١٠
-- فشلوا** بـ`canceling statement due to statement timeout — while locking tuple … in relation "order_counters"`.
-- يعني مشتري بياخد ٥٠٠ بكود قاعدة بيانات خام، والأوردر مابيتعملش.
--
-- الحل: sequence لكل مساحة. `nextval` مابيقفلش أي صف، فالتزامن مايتصفّش. الفجوات مسموحة: رقم الأوردر
-- مرجع للتاجر، مش وثيقة محاسبية — والـsequence بيتعمل أول مرة من آخر رقم موجود + ١ عشان الأرقام
-- القديمة ماتتكررش.
create or replace function public.next_order_no(p_ws uuid)
returns bigint
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_seq text := 'order_no_' || replace(p_ws::text, '-', '');
  v_next bigint;
  v_start bigint;
begin
  if to_regclass('public.' || v_seq) is null then
    -- أول أوردر في المساحة: البداية من آخر رقم مسجّل + ١. النداءان المتزامنان الأولان بيتسابقان على
    -- `create sequence if not exists` — واحد بيكسب والتاني بيمرّ، والاتنين بياخدوا `nextval` مختلف.
    select coalesce(max(order_no), 0) + 1 into v_start from landing_orders where workspace_id = p_ws;
    execute format('create sequence if not exists public.%I start with %s', v_seq, greatest(v_start, 1));
  end if;
  execute format('select nextval(%L)', 'public.' || v_seq) into v_next;
  return v_next;
end;
$function$;

revoke execute on function public.next_order_no(uuid) from public, anon, authenticated;
