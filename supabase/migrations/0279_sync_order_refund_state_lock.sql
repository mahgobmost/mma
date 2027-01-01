-- 0279: sync_order_refund_state تقفل الأوردر قبل ما تقرا منه وتكتب فيه
-- العيب: بتقرا الأوردر بلا قفل وبعدها بتحدّثه — عمليتين مرتجعات في نفس اللحظة ممكن يقرروا على حالة قديمة.
-- الحل: for update على صف الأوردر.

begin;

create or replace function public.sync_order_refund_state()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_cap numeric;
  v_refunded numeric;
  v_order landing_orders;
begin
  select * into v_order from public.landing_orders where id = new.order_id for update;
  if not found then return null; end if;

  v_cap := coalesce(v_order.cod_collected, case when v_order.status = 'delivered' then v_order.total else 0 end, 0);

  select coalesce(sum(amount), 0) into v_refunded
    from public.store_returns
   where order_id = new.order_id and status = 'refunded';

  -- بالظبط: كل اللي دخل رجع. جزئي بيفضل 'paid' والفرق بيتقال في صفحة الأوردر.
  if v_cap > 0 and v_refunded = v_cap and v_order.payment_status is distinct from 'refunded' then
    update public.landing_orders set payment_status = 'refunded' where id = new.order_id;
  -- وتصحيح المبلغ لتحت بيرجّع الحالة: الرد بقى جزئي، فالأوردر مش «مردود بالكامل» تاني.
  elsif v_cap > 0 and v_refunded < v_cap and v_order.payment_status = 'refunded' then
    update public.landing_orders set payment_status = 'paid' where id = new.order_id;
  end if;

  return null;
end
$function$;

revoke all on function public.sync_order_refund_state() from public, anon, authenticated;

commit;
