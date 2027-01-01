-- 0274: رصيد افتتاحي مرة واحدة للوحدات اللي مخزونها الحالي مش مساوي لمجموع حركاتها
-- قرار صاحب المنتج: delta = المخزون الحالي − مجموع الحركات الموجودة (مش الرصيد كله)،
--   والوحدة الصح: خيار لو المنتج ليه خيارات، ومنتج لو مفيش.
-- stock = null أو 0 → مفيش حركة.
-- بعد التنفيذ: مجموع الحركات = المخزون الحالي لكل وحدة.

begin;

with units as (
  select 'product'::text as kind, p.id, p.workspace_id, p.stock
    from public.store_products p
   where not exists (select 1 from public.store_variants v where v.product_id = p.id)
  union all
  select 'variant', v.id, v.workspace_id, v.stock
    from public.store_variants v
),
-- مفتاح الوحدة في الحركة: variant_id الأول، لأن تريجر fill_stock_movement_product
-- بيملا product_id تلقائيًا لأي حركة خيار — فالاعتماد على coalesce(product_id, variant_id)
-- كان بينسب حركات الخيارات للمنتج ويطلع أرصدة غلط.
mv as (
  select coalesce(variant_id, product_id) as unit_id,
         sum(delta) as moves
    from public.stock_movements
   group by 1
),
joined as (
  select u.kind, u.id, u.workspace_id, u.stock,
         coalesce(mv.moves, 0) as moves
    from units u
    left join mv on mv.unit_id = u.id
)
insert into public.stock_movements (workspace_id, product_id, variant_id, delta, reason, note)
select j.workspace_id,
       case when j.kind = 'product' then j.id end,
       case when j.kind = 'variant' then j.id end,
       j.stock - j.moves,
       'opening',
       'رصيد افتتاحي (0274)'
  from joined j
 where j.stock is not null
   and j.stock <> 0
   and j.stock <> j.moves;

commit;
