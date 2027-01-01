drop trigger if exists audit_landing_order_items on public.landing_order_items;
drop trigger if exists audit_landing_orders_ins on public.landing_orders;
drop trigger if exists audit_landing_orders_upd on public.landing_orders;

create trigger audit_landing_orders
  after update on public.landing_orders
  for each row
  when (
    old.status is distinct from new.status
    or old.payment_status is distinct from new.payment_status
    or old.total is distinct from new.total
    or old.unit_price is distinct from new.unit_price
    or old.quantity is distinct from new.quantity
    or old.discount is distinct from new.discount
    or old.fee is distinct from new.fee
    or old.shipping is distinct from new.shipping
  )
  execute function public.audit_row_change();
