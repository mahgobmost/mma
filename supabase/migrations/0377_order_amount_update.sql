-- تعديل مبلغ الأوردر وسطوره في معاملة واحدة.
--
-- العيب: `app/api/orders/amount/route.ts` بيكتب `landing_orders` (سطر ٢٠٢)، وبعده `landing_order_items`
-- (سطر ٢٢٢) — **نداءين REST، يعني معاملتين**. لو التاني فشل، الراوت بيحاول يرجّع الأول بنداء **تالت**
-- (سطور ٢٣٤-٢٣٥). القيد المؤجل (`0309`) بيمنع إن الحالة النهائية تبقى متضاربة، فالأثر الحقيقي مش فاتورة
-- بأرقام متناقضة — الأثر **رسالة خطأ للمستخدم + كتابة تصحيحية بتحتمل تفشل هي كمان**.
--
-- الدالة دي بتعمل الشغلين في معاملة واحدة: إما الاتنين أو ولا حاجة.
--
-- **مهم:** الدالة بتاخد `p_total` جاهز، مش بتحسبه. القيد `landing_orders_total_matches_components` لسه شغال،
-- فالإجمالي لازم يبقى متسق مع مكوّناته (بضاعة + شحن + رسوم − خصم) — الحساب مسؤولية اللي بينادي. والفحص هنا صريح
-- (`is_workspace_editor`) لأن `security definer` بيتخطى RLS — نفس نمط باقي الدوال في المشروع.
begin;

create or replace function public.order_amount_update(
  p_order uuid,
  p_quantity integer,
  p_unit_price numeric,
  p_total numeric,
  p_bundle text,
  p_line uuid default null,
  p_line_qty integer default null
)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_workspace uuid;
  v_order public.landing_orders;
  v_line_qty integer;
begin
  if p_order is null then
    raise exception 'order_amount_update: رقم الأوردر مطلوب' using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'order_amount_update: الكمية لازم تكون ١ على الأقل' using errcode = '22023';
  end if;
  if p_total is null or p_total < 0 then
    raise exception 'order_amount_update: الإجمالي لازم يكون صفر أو أكتر' using errcode = '22023';
  end if;

  -- `landing_orders` مالهاش `deleted_at` ولا `updated_at` (دورت في كل `alter table`): الأعمدة اللي بنكتبها
  -- هي بس اللي الراوت بيكتبها، عشان الدالة ماتعتمدش على عمود مش موجود.
  select workspace_id into v_workspace from public.landing_orders where id = p_order;
  if v_workspace is null then
    raise exception 'order_not_found: مفيش أوردر بالرقم ده' using errcode = 'P0002';
  end if;
  if not public.is_workspace_editor(v_workspace) then
    raise exception 'workspace_read_only: مش من حقك تعدّل في المساحة دي — تحتاج صلاحية تعديل' using errcode = '42501';
  end if;

  update public.landing_orders
     set quantity = p_quantity,
         unit_price = p_unit_price,
         total = p_total,
         bundle = p_bundle
   where id = p_order
  returning * into v_order;

  if p_line is not null then
    if p_line_qty is null or p_line_qty < 1 then
      raise exception 'order_amount_update: كمية السطر لازم تكون ١ على الأقل' using errcode = '22023';
    end if;
    update public.landing_order_items
       set qty = p_line_qty
     where id = p_line and order_id = p_order
    returning qty into v_line_qty;
    if v_line_qty is null then
      -- السطر مش تبع الأوردر: بنرمي، فالتراجع بيسحب تعديل الأوردر كمان (معاملة واحدة).
      raise exception 'line_not_found: السطر مش تبع الأوردر ده' using errcode = 'P0002';
    end if;
  end if;

  return json_build_object(
    'id', v_order.id,
    'quantity', v_order.quantity,
    'unit_price', v_order.unit_price,
    'total', v_order.total,
    'bundle', v_order.bundle,
    'line_qty', v_line_qty
  );
end;
$function$;

revoke all on function public.order_amount_update(uuid, integer, numeric, numeric, text, uuid, integer) from public;
grant execute on function public.order_amount_update(uuid, integer, numeric, numeric, text, uuid, integer) to authenticated, service_role;

commit;
