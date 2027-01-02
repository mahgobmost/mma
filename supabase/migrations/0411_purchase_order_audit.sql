-- 0411: أوامر الشراء بتتسجل في `audit_log` — إنشاء وتحويل حالة ووصول.
--
-- العيب المقيس: أمر شراء ٥ × ٤٠ = ٢٠٠ ج.م اتعمل → «استلمت» → المخزون ٠→٥، و`stock_movements` فيه
-- `delta:+5 reason:"restock"`، و`audit_log` فيه سطر لـ`store_products` — **وصفر صفوف لـ`purchase_orders`**.
-- يعني الحالة اتغيّرت والفلوس دخلت والمستند اللي بيفسّرها مالوش أثر في السجل.
--
-- الكاتب واحد: تريجر على الجدول نفسه، زي `order_stock_apply` على الأوردرات. أي مسار بيكتب أمر شراء —
-- الشاشة، استيراد، أو دالة — بيسجّل، مش الشاشة بس.
begin;

create or replace function public.purchase_order_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (workspace_id, action, entity, entity_id, after)
    values (new.workspace_id, 'create', 'purchase_orders', new.id::text, to_jsonb(new));
    return new;
  end if;
  if tg_op = 'UPDATE' then
    -- كل تحويل حالة سطر، والوصول ليه سطر باسمه (received_at بيتكتب في نفس التحويل).
    if new.status is distinct from old.status then
      insert into public.audit_log (workspace_id, action, entity, entity_id, before, after)
      values (
        new.workspace_id,
        case when new.status = 'received' then 'receive' else 'status' end,
        'purchase_orders',
        new.id::text,
        jsonb_build_object('status', old.status, 'received_at', old.received_at),
        jsonb_build_object('status', new.status, 'received_at', new.received_at)
      );
    end if;
    return new;
  end if;
  return new;
end;
$$;

drop trigger if exists purchase_order_audit on public.purchase_orders;
create trigger purchase_order_audit
after insert or update of status on public.purchase_orders
for each row execute function public.purchase_order_audit();

commit;
