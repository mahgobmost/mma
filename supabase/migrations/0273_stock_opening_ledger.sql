-- 0273: حركة «opening» عند فتح مخزون ابتدائي
-- قرار صاحب المنتج: أي insert لمنتج/خيار بمخزون > 0 يكتب حركة opening في stock_movements،
--   عشان الدفتر يبقى قابل للتسوية مع الرصيد الحالي.
-- أول تعيين من null لقيمة على UPDATE متغطي بالفعل بـstock_adjustment_ledger (بيكتب الفرق adjustment).
-- clear_product_stock_on_variant بيطفي العلم app.stock_ledger عشان مايحصلش تسجيل مزدوج — التريجر ده
--   بيحترم نفس العلم.
-- قيد reason مكانش فيه 'opening' — بنعيد بناءه بنفس القيم + opening.

begin;

alter table public.stock_movements drop constraint if exists stock_movements_reason_check;

alter table public.stock_movements add constraint stock_movements_reason_check
  check (reason = any (array['sale','oversold','return','restock','cancelled','returned',
                              'shipment_returned','adjustment','correction','opening']));

create or replace function public.stock_opening_ledger()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if coalesce(current_setting('app.stock_ledger', true), 'off') = 'on' then
    return new;
  end if;

  if coalesce(new.stock, 0) > 0 then
    insert into public.stock_movements (workspace_id, product_id, variant_id, delta, reason)
    values (
      new.workspace_id,
      case when tg_table_name = 'store_products' then new.id end,
      case when tg_table_name = 'store_variants' then new.id end,
      new.stock,
      'opening'
    );
  end if;

  return new;
end
$function$;

revoke all on function public.stock_opening_ledger() from public, anon, authenticated;

drop trigger if exists stock_opening_ledger_trg on public.store_products;
create trigger stock_opening_ledger_trg
  after insert on public.store_products
  for each row execute function public.stock_opening_ledger();

drop trigger if exists stock_opening_ledger_trg on public.store_variants;
create trigger stock_opening_ledger_trg
  after insert on public.store_variants
  for each row execute function public.stock_opening_ledger();

commit;
