-- 0402: الأوردر بيعرف إنه مرتجع — كاتب واحد، ومقفول على التزامن، ومحسوب بعد التغيير.
--
-- **العيب المقيس على الحي:** مرتجع على أوردر #72 مشي `requested → approved → received` على
-- `store_returns`، و`landing_orders` **مااتغيّرش فيه ولا حقل**: `status` فضل `delivered` و`returned_at`
-- فضل `null`. البضاعة رجعت للمخزن والأوردر لسه محسوب مسلَّم، والتقارير بتعدّه إيراد.
--
-- **النسخة الأولى من الملف ده كانت غلط في خمس حاجات، وده الإصلاح:**
--   ١) الترتيب: لازم تتنادى **بعد** تغيير حالة المرتجع، مش قبله — غير كده بتجمع المرتجعات بحالتها القديمة.
--      عشان كده الدالة بتاخد **رقم المرتجع** وتقرا حالته بنفسها، وبترفض لو المرتجع لسه مش مستلم.
--   ٢) التزامن: `for update` على صف الأوردر — مرتجعين متزامنين مايقدروش يقروا نفس العدّ ويعلنوا اكتمال غلط.
--   ٣) مرتجع بلا بنود: مفيش كمية رجعت، فمفيش `returned_at`. الصفر مكان «مفيش بنود» كان بيكتب تاريخ رجوع
--      لبضاعة ماتسجلتش.
--   ٤) أوردر بلا بنود مباعة: الاكتمال مجهول — التاريخ بيتسجل (البضاعة رجعت فعلًا) والحالة **مابتتقلبش**،
--      بدل ما تفضل معلّقة على صفر.
--   ٥) الاكتمال **لكل منتج/خيار** مقابل الكمية المباعة لنفسه، مش مجموع الكميات: مرتجع متداخل (٣ من ٥ من
--      منتج أ و٢ من ٢ من منتج ب) كان بيعلن اكتمال وهو ناقص.
--
-- **اللي مابيتغيّرش:** إعادة المخزون تفضل جوه `store_return_set_status` (لو اتشالت من هناك، المخزون مش هيرجع)،
-- والدالة دي مابتلمسش `payment_status` — الفلوس ليها مسارها، و`refunded` من غير `received` مسموح.
-- **اسم الباراميتر `p_order` بالاسم القديم عن قصد:** الحي اتنفّذ عليه نسخة قديمة بنفس التوقيع
-- `(uuid)` وبنفس الاسم، و`create or replace` بالاسم نفسه = استبدال سلس بصفر نافذة كسر. الاسم لسه
-- بيقول «الأوردر»، لكن اللي بياخده بقى **رقم المرتجع** — والدالة بتجيب الأوردر منه بنفسها.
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

  -- الحالة بتتقرا **بعد** التغيير. مرتجع لسه مطلوب أو موافق عليه مابيعلّمش الأوردر إنه رجع.
  if v_status not in ('received', 'refunded') then
    return query
      select v_status, o.status, o.returned_at, false
        from public.landing_orders o where o.id = v_order;
    return;
  end if;

  -- قفل الصف: مرتجعين متزامنين على نفس الأوردر بيتسلسلوا، فالتاني بيعدّ بعد الأول ما خلّص.
  perform 1 from public.landing_orders o where o.id = v_order for update;

  -- بضاعة رجعت فعلًا في المرتجع ده؟ مرتجع بلا بنود مابيكتبش تاريخ رجوع.
  select count(*) into v_items
    from public.store_return_items ri
   where ri.return_id = p_order
     and ri.quantity > 0;

  if v_items > 0 then
    update public.landing_orders
       set returned_at = coalesce(returned_at, now())
     where id = v_order;
  end if;

  -- الاكتمال لكل منتج/خيار: مجموع اللي رجع (مستلم أو مردود) مقابل اللي اتباع لنفس المنتج/الخيار.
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

  -- أوردر بلا بنود مباعة: الاكتمال مجهول، فالحالة مابتتقلبش. التاريخ اتسجل فوق لو البضاعة رجعت.
  if v_lines > 0 and v_missing = 0 then
    update public.landing_orders
       set status = 'returned'
     where id = v_order
       and status is distinct from 'returned';
  end if;

  return query
    select v_status, o.status, o.returned_at, (v_lines > 0 and v_missing = 0)
      from public.landing_orders o
     where o.id = v_order;
end;
$function$;

revoke all on function public.order_mark_returned(uuid) from public, anon;
grant execute on function public.order_mark_returned(uuid) to authenticated, service_role;
