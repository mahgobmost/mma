-- 0309 — سطور الأوردر كانت بتقرا بس: مفيش أي سياسة كتابة، فأي تعديل/إضافة/حذف من
-- جلسة المستخدم بيرجع صفر صف والتطبيق بيقول للمستخدم «جرّب تاني».
--
-- المقيس على الحي: `landing_order_items` عليها **سياسة واحدة** (`landing_order_items_read`
-- — SELECT لأي عضو في المساحة). الـgrants بتاعة `authenticated` فيها INSERT/UPDATE/DELETE،
-- بس RLS مابيسمحش بحاجة من غير سياسة. عشان كده الباني لفّها وكتب بحساب السيرفر.
--
-- الإصلاح — تلات سياسات للإديتور بنفس `is_workspace_editor` بتاعة `0300`/`0301`:
--   INSERT / UPDATE / DELETE، وكلها بتشترط كمان إن السطر يفضل مربوط بأوردر في **نفس**
--   المساحة (using و with check)، فإديتور ماينفعش يكتب سطر في أوردر مساحة تانية ولا
--   ينقل سطر لمساحة تانية.
--
-- + **trigger مؤجّل** على السطور يعيد فحص إجمالي الأوردر بعد أي تعديل/إضافة/حذف:
--   total = Σ(unit_price × qty) + shipping + fee − discount
--   مؤجّل (deferrable initially deferred) مش فوري، لأن التطبيق بيعدّل السطر وبعدين
--   يحدّث إجمالي الأوردر في نفس العملية — الفحص الفوري كان هيرفض تعديل سليم.
--   وده اللي بيقفل الثغرة: إديتور يغيّر `unit_price` أو `qty` والإجمالي مايتراجعش عليه.
--
-- البيانات الحالية متوافقة: 68 سطر · 0 من غير أوردر · 0 مربوط بأوردر مساحة تانية.

begin;

drop policy if exists landing_order_items_update on public.landing_order_items;
drop policy if exists landing_order_items_insert on public.landing_order_items;
drop policy if exists landing_order_items_delete on public.landing_order_items;

create policy landing_order_items_insert on public.landing_order_items
  for insert
  to authenticated
  with check (
    public.is_workspace_editor(workspace_id)
    and exists (
      select 1 from public.landing_orders o
       where o.id = landing_order_items.order_id
         and o.workspace_id = landing_order_items.workspace_id
    )
  );

create policy landing_order_items_update on public.landing_order_items
  for update
  to authenticated
  using (
    public.is_workspace_editor(workspace_id)
    and exists (
      select 1 from public.landing_orders o
       where o.id = landing_order_items.order_id
         and o.workspace_id = landing_order_items.workspace_id
    )
  )
  with check (
    public.is_workspace_editor(workspace_id)
    and exists (
      select 1 from public.landing_orders o
       where o.id = landing_order_items.order_id
         and o.workspace_id = landing_order_items.workspace_id
    )
  );

create policy landing_order_items_delete on public.landing_order_items
  for delete
  to authenticated
  using (
    public.is_workspace_editor(workspace_id)
    and exists (
      select 1 from public.landing_orders o
       where o.id = landing_order_items.order_id
         and o.workspace_id = landing_order_items.workspace_id
    )
  );

create or replace function public.landing_order_items_total_matches()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_order uuid;
  v_total numeric;
  v_ship  numeric;
  v_fee   numeric;
  v_disc  numeric;
  v_sum   numeric;
  v_exp   numeric;
begin
  v_order := coalesce(new.order_id, old.order_id);

  select o.total, o.shipping, o.fee, o.discount
    into v_total, v_ship, v_fee, v_disc
    from public.landing_orders o
   where o.id = v_order;

  -- الأوردر نفسه اتمسح في نفس العملية (cascade) — مفيش حاجة نقيسها
  if not found or v_total is null then
    return null;
  end if;

  select coalesce(sum(i.unit_price * i.qty), 0)
    into v_sum
    from public.landing_order_items i
   where i.order_id = v_order;

  v_exp := v_sum + coalesce(v_ship, 0) + coalesce(v_fee, 0) - coalesce(v_disc, 0);

  if v_total <> v_exp then
    raise exception 'order_total_not_components: الإجمالي % مش مساوي السطور % + شحن % + رسوم % − خصم % = %',
      v_total, v_sum, coalesce(v_ship,0), coalesce(v_fee,0), coalesce(v_disc,0), v_exp
      using errcode = '23514';
  end if;

  return null;
end
$function$;

drop trigger if exists landing_order_items_total_matches on public.landing_order_items;
create constraint trigger landing_order_items_total_matches
  after insert or update or delete on public.landing_order_items
  deferrable initially deferred
  for each row execute function public.landing_order_items_total_matches();

commit;
