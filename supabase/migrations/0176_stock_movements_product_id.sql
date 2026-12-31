-- 0176_stock_movements_product_id.sql
-- B2-3: 13 من 71 حركة مخزون عندها product_id = NULL (كلها variant-level)،
--       لأن order_stock_apply / order_stock_reverse / order_items_stock_reverse
--       بيكتبوا variant_id من غير product_id. أي تقرير بيجمّع بالمنتج بيفوتهم.
--       1) باك-فيل للـ13 (كلهم resolvable من store_variants).
--       2) trigger BEFORE INSERT بيملا product_id من الـvariant — عشان ميرجعوش.
update public.stock_movements sm
   set product_id = v.product_id
  from public.store_variants v
 where sm.variant_id = v.id
   and sm.product_id is null
   and v.product_id is not null;

create or replace function public.fill_stock_movement_product()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.product_id is null and new.variant_id is not null then
    select v.product_id into new.product_id
      from public.store_variants v
     where v.id = new.variant_id;
  end if;
  return new;
end;
$$;

drop trigger if exists fill_stock_movement_product on public.stock_movements;
create trigger fill_stock_movement_product
  before insert on public.stock_movements
  for each row execute function public.fill_stock_movement_product();
