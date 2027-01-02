-- رجوع 0369: جسم `0368` بالحرف (سيكوينس لكل مساحة، بلا معالج سباق).
-- السيكوينسات اللي اتعملت بتفضل — مابتغيّرش أي رقم.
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
