-- 0369: إنشاء السيكوينس في `next_order_no` مايوقّعش النداء الأول المتزامن.
--
-- العطل المقيس (على سيرفر 17.12، ١٠ جلسات متزامنة، كل واحدة ثانية جوّه الترنزاكشن، statement_timeout=8s):
--   • الدالة القديمة (صف واحد في `order_counters`): 8/50 فشل بـ`canceling statement due to statement timeout`.
--   • `0368` (سيكوينس لكل مساحة) والمساحة **جديدة**: 9/50 فشل بـ
--     `duplicate key value violates unique constraint "pg_class_relname_nsp_index"`.
--     السبب: `create sequence if not exists` **مش ذرّي** ضد الإنشاء المتزامن — جلستين بيشوفوا
--     `to_regclass` فاضي، والاتنين بينفّذوا `create`، والتانية بتقع على فهرس `pg_class`.
--   • `0368` بعد ما السيكوينس موجود: 0/50.
--
-- الإصلاح: نفس الدالة بالحرف، وحول `create sequence` معالج استثناء للسباق وحده. الجلسة اللي بتخسر
-- السباق مابتقعش — السيكوينس بقى موجود (عملته التانية) والـ`nextval` بعدها بيلاقيه.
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
    select coalesce(max(order_no), 0) + 1 into v_start from landing_orders where workspace_id = p_ws;
    begin
      execute format('create sequence if not exists public.%I start with %s', v_seq, greatest(v_start, 1));
    exception
      when unique_violation or duplicate_table then
        -- جلسة تانية أنشأته في نفس اللحظة. مش خطأ: اللي بعده `nextval` على سيكوينس موجود.
        null;
    end;
  end if;
  execute format('select nextval(%L)', 'public.' || v_seq) into v_next;
  return v_next;
end;
$function$;

revoke execute on function public.next_order_no(uuid) from public, anon, authenticated;
