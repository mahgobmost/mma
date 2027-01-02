-- 0402: الأوردر بيعرف إنه مرتجع — كاتب واحد للحقيقة، والمسارات بتنادي عليه.
--
-- **العيب المقيس على الحي:** مرتجع على أوردر #72 مشي `requested → approved → received` على
-- `store_returns`، و`landing_orders` **مااتغيّرش فيه ولا حقل**: `status` فضل `delivered` و`returned_at`
-- فضل `null`. يعني البضاعة رجعت للمخزن والأوردر لسه محسوب **مسلَّم** — والتقارير بتعدّه إيراد.
--
-- السبب: الكاتب الوحيد لـ`returned_at` كان إجراء «تم الإرجاع» القديم في صفحة الأوردر. موديول المرتجعات
-- بيمشي على جدول تاني وماكانش بينده عليه. ده **كاتبين لحقيقة واحدة**، وواحد بس شغال.
--
-- **الشكل اللي بيمنع رجوع العيب:** دالة واحدة `order_mark_returned` هي اللي بتكتب حقيقة «الأوردر رجع»،
-- وأي مسار (موديول المرتجعات، الإجراء القديم، أي مسار جاي) بينادي عليها بدل ما يكتب بنفسه.
--
-- القواعد اللي الدالة بتحافظ عليها:
--   • `returned_at` بيتسجل **عند أول استلام** (`coalesce(returned_at, now())`) — إعادة النداء مابتغيّرش التاريخ.
--   • `status='returned'` **بس لما كل كميات الأوردر ترجع** — مرتجع جزئي بياخد التاريخ ومايقلبش حالة الأوردر.
--   • `payment_status` **مالهاش دعوة**: الفلوس ليها مسارها (`refunded` من غير `received` مسموح)، والدالة
--     دي مابتلمسهاش.
--   • الحالة مابترجعش لورا: لو الأوردر `returned` خلاص، النداء التاني بيسيبه.
create or replace function public.order_mark_returned(p_order uuid)
returns table (order_status text, order_returned_at timestamptz, all_back boolean)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_workspace uuid;
  v_ordered   integer;
  v_back      integer;
begin
  if p_order is null then
    raise exception 'order_mark_returned: رقم الأوردر مطلوب' using errcode = '22023';
  end if;

  select o.workspace_id into v_workspace from public.landing_orders o where o.id = p_order;
  if v_workspace is null then
    raise exception 'order_not_found: مفيش أوردر بالرقم ده' using errcode = 'P0002';
  end if;
  if not public.is_workspace_editor(v_workspace) then
    raise exception 'workspace_read_only: مش من حقك تعدّل في المساحة دي — تحتاج صلاحية تعديل' using errcode = '42501';
  end if;

  -- أول استلام: التاريخ بيتسجل مرة واحدة. استلام تاني مابيحرّكش التاريخ اللي العميل شافه.
  update public.landing_orders
     set returned_at = coalesce(returned_at, now())
   where id = p_order;

  select coalesce(sum(li.qty), 0) into v_ordered
    from public.landing_order_items li
   where li.order_id = p_order;

  -- «رجعت» = بنود مرتجع اتستلمت أو اترد فلوسها. الطلب المرفوض مش رجوع.
  select coalesce(sum(ri.quantity), 0) into v_back
    from public.store_return_items ri
    join public.store_returns r on r.id = ri.return_id
   where r.order_id = p_order
     and r.status in ('received', 'refunded');

  if v_ordered > 0 and v_back >= v_ordered then
    update public.landing_orders
       set status = 'returned'
     where id = p_order
       and status is distinct from 'returned';
  end if;

  return query
    select o.status, o.returned_at, (v_ordered > 0 and v_back >= v_ordered)
      from public.landing_orders o
     where o.id = p_order;
end;
$function$;

revoke all on function public.order_mark_returned(uuid) from public, anon;
grant execute on function public.order_mark_returned(uuid) to authenticated, service_role;
