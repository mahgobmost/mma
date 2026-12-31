-- What the shop paid for a piece, and what it ordered to get more.
--
-- Stock on its own answers «how many». A merchant also needs «how much did it cost me» to know whether
-- the price she charges leaves anything, and «what is on its way» to know whether to buy again. This
-- adds the cost to the product and the purchase order as a real document: lines, a supplier, a state,
-- and a receiving step that puts the pieces on the shelf through the same ledger every sale uses.
begin;

-- The cost of one piece. Null means the shop has not said, which is not the same as zero: a margin
-- computed against a missing cost is a wrong number dressed as a real one.
alter table public.store_products add column if not exists cost numeric(12, 2) check (cost is null or cost >= 0);
alter table public.store_variants add column if not exists cost numeric(12, 2) check (cost is null or cost >= 0);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  -- The shop she bought from. Free text on purpose: most Egyptian shops buy from a supplier they know
  -- by name, not from a vendor record.
  supplier text not null,
  status text not null default 'draft' check (status in ('draft', 'ordered', 'received', 'cancelled')),
  expected_at date,
  notes text,
  created_at timestamptz not null default now(),
  received_at timestamptz
);

create index if not exists purchase_orders_ws_idx on public.purchase_orders (workspace_id, created_at desc);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.store_products(id) on delete cascade,
  variant_id uuid references public.store_variants(id) on delete set null,
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12, 2) not null check (unit_cost >= 0)
);

create index if not exists purchase_order_items_po_idx on public.purchase_order_items (purchase_order_id);

alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;

drop policy if exists purchase_orders_member on public.purchase_orders;
create policy purchase_orders_member on public.purchase_orders for all to authenticated
  using (is_workspace_member(workspace_id)) with check (is_workspace_member(workspace_id));

drop policy if exists purchase_order_items_member on public.purchase_order_items;
create policy purchase_order_items_member on public.purchase_order_items for all to authenticated
  using (exists (select 1 from public.purchase_orders po where po.id = purchase_order_id and is_workspace_member(po.workspace_id)))
  with check (exists (select 1 from public.purchase_orders po where po.id = purchase_order_id and is_workspace_member(po.workspace_id)));

grant select, insert, update, delete on public.purchase_orders to authenticated;
grant select, insert, update, delete on public.purchase_order_items to authenticated;

-- Receiving a purchase order is one act: the pieces arrive, the count goes up, and the ledger says why.
-- It runs once — a second call on a received order raises instead of doubling the shelf.
create or replace function public.purchase_order_receive(p_po uuid)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $fn$
declare
  po public.purchase_orders;
  line record;
begin
  select * into po from public.purchase_orders where id = p_po;
  if not found then
    raise exception 'purchase_order_not_found';
  end if;
  if not is_workspace_member(po.workspace_id) then
    raise exception 'not_allowed';
  end if;
  if po.status = 'received' then
    raise exception 'already_received';
  end if;
  if po.status = 'cancelled' then
    raise exception 'cancelled';
  end if;

  for line in select * from public.purchase_order_items where purchase_order_id = p_po loop
    if line.variant_id is not null then
      update public.store_variants
         set stock = coalesce(stock, 0) + line.quantity,
             cost = line.unit_cost
       where id = line.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason)
      values (po.workspace_id, line.variant_id, line.quantity, 'restock');
    else
      update public.store_products
         set stock = coalesce(stock, 0) + line.quantity,
             cost = line.unit_cost
       where id = line.product_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason)
      values (po.workspace_id, null, line.quantity, 'restock');
    end if;
  end loop;

  update public.purchase_orders
     set status = 'received', received_at = now()
   where id = p_po
  returning * into po;

  return po;
end;
$fn$;

grant execute on function public.purchase_order_receive(uuid) to authenticated;

commit;
