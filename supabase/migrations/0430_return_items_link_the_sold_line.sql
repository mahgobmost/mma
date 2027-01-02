-- 0430: بند المرتجع بيسند على بند الأوردر اللي اتباع — مش على المنتج.
--
-- **العيب:** `store_return_items` فيها `product_id` و`variant_id` وبس. والتحقق من «الكمية اللي رجعت
-- مقابل اللي اتباع» كان بيتم بجمع كل بنود نفس المنتج، فمنتج اتباع في بندين (بسعرين) مالوش بند،
-- ومنتج مش في الأوردر أصلًا كان بيتقبل بالاسم. المرتجع بيرجع مخزون وفلوس، فالربط لازم يكون بالبند.
--
-- **قاعدتان مقصودتان:**
--   • الربط للقديم بس بيتعمل لما يكون **وحيد ومؤكد**؛ الغامض يفضل `null` — تخمين البند بيحط الفلوس
--     على سعر غلط.
--   • **الجديد مايتكتبش `null` خالص:** المرتجع الجديد بيعدي من `store_return_add_item` وبس، والدالة
--     بترفض لو الأوردر فيه أكتر من بند مطابق (`ambiguous_line`) — «اختار البند» أحسن من صف بلا بند.
begin;

alter table store_return_items
  add column if not exists order_item_id uuid references landing_order_items(id) on delete set null;

create index if not exists store_return_items_line_idx on store_return_items (order_item_id);

-- الربط للصفوف القديمة: بند واحد بالظبط في نفس الأوردر بنفس (منتج، خيار) — غير كده يفضل null.
with candidates as (
  select ri.id as return_item_id,
         count(loi.id) as matches,
         min(loi.id::text)::uuid as only_line
    from store_return_items ri
    join store_returns r on r.id = ri.return_id
    join landing_order_items loi
      on loi.order_id = r.order_id
     and loi.product_id is not distinct from ri.product_id
     and loi.variant_id is not distinct from ri.variant_id
   where ri.order_item_id is null
   group by ri.id
)
update store_return_items ri
   set order_item_id = c.only_line
  from candidates c
 where c.return_item_id = ri.id
   and c.matches = 1;

/**
 * إضافة بند لمرتجع: البند من نفس الأوردر، والكمية من البند نفسه، والقيد في القاعدة.
 * `p_order_item` إجباري — مفيش صف بلا بند من هنا، وده اللي بيمنع تكرار الغلط بشكل أنضف.
 */
create or replace function store_return_add_item(p_return uuid, p_order_item uuid, p_quantity integer, p_restock boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_return   store_returns;
  v_line     landing_order_items;
  v_returned integer;
  v_left     integer;
  v_title    text;
begin
  if p_return is null then return jsonb_build_object('ok', false, 'code', 'return_not_found'); end if;
  select * into v_return from store_returns where id = p_return for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'return_not_found'); end if;
  if not public.is_workspace_editor(v_return.workspace_id) then
    return jsonb_build_object('ok', false, 'code', 'not_allowed');
  end if;
  if p_order_item is null then return jsonb_build_object('ok', false, 'code', 'line_required'); end if;

  -- البند نفسه، من نفس أوردر المرتجع. بند اتشال بعد البيع = `line_missing` صريح، مش صفر في السكوت.
  select * into v_line from landing_order_items where id = p_order_item;
  if not found then return jsonb_build_object('ok', false, 'code', 'line_missing'); end if;
  if v_line.order_id <> v_return.order_id then
    return jsonb_build_object('ok', false, 'code', 'line_not_in_order');
  end if;

  if p_quantity is null or p_quantity <= 0 then return jsonb_build_object('ok', false, 'code', 'bad_quantity'); end if;

  -- الكمية المباعة من البند نفسه، والمرتجع على البند نفسه — مش مجموع المنتج.
  select coalesce(sum(quantity), 0) into v_returned
    from store_return_items
   where order_item_id = p_order_item
     and return_id <> p_return;
  v_left := v_line.qty - v_returned;
  if p_quantity > v_left then
    return jsonb_build_object('ok', false, 'code', 'over_return', 'remaining', greatest(v_left, 0));
  end if;

  v_title := coalesce(nullif(btrim(coalesce(v_line.name, '')), ''), 'بند');

  insert into store_return_items (return_id, order_item_id, product_id, variant_id, title, quantity, restock)
  values (p_return, p_order_item, v_line.product_id, v_line.variant_id, v_title, p_quantity, coalesce(p_restock, true));

  return jsonb_build_object('ok', true, 'remaining', v_left - p_quantity);
end $$;

grant execute on function store_return_add_item(uuid, uuid, integer, boolean) to authenticated;

-- البند المطابق الوحيد لبند مكتوب بالاسم (منتج/خيار): بيرجع البند أو `ambiguous_line` أو `no_line`.
create or replace function store_return_line_for(p_order uuid, p_product uuid, p_variant uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_id    uuid;
begin
  if p_order is null then return jsonb_build_object('ok', false, 'code', 'order_not_found'); end if;
  select count(*), min(id::text)::uuid into v_count, v_id
    from landing_order_items
   where order_id = p_order
     and product_id is not distinct from p_product
     and variant_id is not distinct from p_variant;
  if v_count = 0 then return jsonb_build_object('ok', false, 'code', 'no_line'); end if;
  if v_count > 1 then return jsonb_build_object('ok', false, 'code', 'ambiguous_line', 'matches', v_count); end if;
  return jsonb_build_object('ok', true, 'line', v_id);
end $$;

grant execute on function store_return_line_for(uuid, uuid, uuid) to authenticated;

commit;
