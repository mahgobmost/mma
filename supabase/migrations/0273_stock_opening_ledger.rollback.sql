-- 0273 rollback
-- تنبيه: لو فيه صفوف reason='opening' اتكتبت، إعادة القيد القديم هتفشل. امسحهم الأول لو محتاج ترجع.

begin;

drop trigger if exists stock_opening_ledger_trg on public.store_products;
drop trigger if exists stock_opening_ledger_trg on public.store_variants;
drop function if exists public.stock_opening_ledger();

alter table public.stock_movements drop constraint if exists stock_movements_reason_check;
alter table public.stock_movements add constraint stock_movements_reason_check
  check (reason = any (array['sale','oversold','return','restock','cancelled','returned',
                              'shipment_returned','adjustment','correction']));

commit;
