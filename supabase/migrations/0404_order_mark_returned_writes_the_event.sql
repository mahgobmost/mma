-- 0404: التحويل لـ«مرتجع» بيكتب سطر في سجل الأوردر — من نفس النقطة اللي كتبت `returned_at`.
--
-- **العيب المقيس على الحي:** أوردر #72 بقى `returned` و`returned_at` مضبوط، وسجل الأوردر لسه ٤ سطور
-- كلهم بتاريخ ١ يناير (تأكيد → تجهيز → توصيل → تم التوصيل). الحالة اتغيّرت والسجل مابيقولش **إمتى ولا ليه**.
--
-- القاعدة اللي الملف ده بيحققها: **أي تحويل حالة على الأوردر بيكتب سطر**، والسطر بيتكتب من **نفس النقطة**
-- اللي كتبت التحويل — جوه الدالة، في نفس الترانسكشن. من الراوت أو من الشاشة كان ممكن ينسى، والنسيان
-- هو العيب نفسه.
--
-- السطر بيتكتب مرة واحدة: لو النداء اتكرر ولا حاجة اتغيّرت، مفيش سطر جديد.
create or replace function public.order_mark_returned(p_order uuid)
returns table (return_status text, order_status text, order_returned_at timestamptz, all_back boolean)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_order     uuid;
  v_workspace uuid;
  v_status    text;
  v_items     integer;
  v_lines     integer;
  v_missing   integer;
  v_stamped   integer := 0;
  v_flipped   integer := 0;
  v_actor     uuid := auth.uid();
begin
  if p_order is null then
    raise exception 'order_mark_returned: رقم المرتجع مطلوب' using errcode = '22023';
  end if;

  select r.order_id, r.status, r.workspace_id into v_order, v_status, v_workspace
    from public.store_returns r
   where r.id = p_order;

  if v_order is null then
    raise exception 'return_not_found: مفيش مرتجع بالرقم ده' using errcode = 'P0002';
  end if;
  if not public.is_workspace_editor(v_workspace) then
    raise exception 'workspace_read_only: مش من حقك تعدّل في المساحة دي — تحتاج صلاحية تعديل' using errcode = '42501';
  end if;

  if v_status not in ('received', 'refunded') then
    return query
      select v_status, o.status, o.returned_at, false
        from public.landing_orders o where o.id = v_order;
    return;
  end if;

  perform 1 from public.landing_orders o where o.id = v_order for update;

  select count(*) into v_items
    from public.store_return_items ri
   where ri.return_id = p_order
     and ri.quantity > 0;

  if v_items > 0 then
    update public.landing_orders
       set returned_at = coalesce(returned_at, now())
     where id = v_order
       and returned_at is null;
    get diagnostics v_stamped = row_count;
  end if;

  select count(*) into v_lines
    from public.landing_order_items li
   where li.order_id = v_order;

  select count(*) into v_missing
    from (
      select li.product_id, li.variant_id, sum(li.qty) as sold
        from public.landing_order_items li
       where li.order_id = v_order
       group by 1, 2
    ) s
    left join (
      select ri.product_id, ri.variant_id, sum(ri.quantity) as back
        from public.store_return_items ri
        join public.store_returns r on r.id = ri.return_id
       where r.order_id = v_order
         and r.status in ('received', 'refunded')
       group by 1, 2
    ) b
      on b.product_id is not distinct from s.product_id
     and b.variant_id is not distinct from s.variant_id
   where coalesce(b.back, 0) < s.sold;

  if v_lines > 0 and v_missing = 0 then
    update public.landing_orders
       set status = 'returned'
     where id = v_order
       and status is distinct from 'returned';
    get diagnostics v_flipped = row_count;
  end if;

  -- السطر من نفس النقطة اللي غيّرت: لو مفيش تغيير، مفيش سطر. والسجل بيقول الحالة اللي الأوردر بقى
  -- عليها والسبب، عشان اللي بيفتح الأوردر بعد شهر يعرف إمتى وليه.
  if v_stamped + v_flipped > 0 then
    insert into public.order_tracking_events (workspace_id, order_id, status, note, created_by)
    select v_workspace, v_order,
           case when v_flipped > 0 then 'returned' else (select o.status from public.landing_orders o where o.id = v_order) end,
           case when v_flipped > 0
                then 'الأوردر رجع: كل الكميات اتستلمت'
                else 'استلام مرتجع: البضاعة رجعت للمخزن' end,
           v_actor;
  end if;

  return query
    select v_status, o.status, o.returned_at, (v_lines > 0 and v_missing = 0)
      from public.landing_orders o
     where o.id = v_order;
end;
$function$;

revoke all on function public.order_mark_returned(uuid) from public, anon;
grant execute on function public.order_mark_returned(uuid) to authenticated, service_role;
