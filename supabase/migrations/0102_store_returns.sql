-- Returns: the parcel that comes back.
--
-- An order can be delivered and still be wrong: a size that does not fit, a colour that is not the one
-- photographed, a piece that arrived broken. Until now the only answer the system had was `returned` on
-- the order itself, which loses the two facts a merchant needs afterwards — what came back and why — and
-- cannot put the pieces back on the shelf.
--
-- Two tables and one function:
--   * `store_returns` is the request: one row per order that comes back, with the reason and the state it
--     is in (طلب · موافقة · مستلم · مردود). `amount` is what the customer is owed, written when it is
--     known rather than computed here: a return's money is a decision, not arithmetic;
--   * `store_return_items` is what is inside it: a product, an option, a quantity, whether it goes back on
--     the shelf, and a copy of the name at the moment of the return. A product can be renamed or deleted
--     later; the return has to keep saying what it was, so the name is copied and the references are
--     `on delete set null`;
--   * `store_return_set_status` moves one return along and restocks it on `received`. Restocking is the
--     only write that has to be atomic with the state: a return marked received with the pieces not back
--     on the shelf is stock the shop believes it has and cannot sell.
--
-- Restock only touches an option that counts its stock. `stock is null` means «we do not count this», so
-- there is nothing to give back — writing a number there would silently start counting a shop that chose
-- not to count.
begin;

create table if not exists store_returns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  order_id uuid not null references landing_orders(id) on delete cascade,
  -- طلب → موافقة → مستلم → مردود. Forward only: an order that was refunded cannot go back to requested.
  status text not null default 'requested'
    check (status in ('requested', 'approved', 'received', 'refunded')),
  reason text not null default 'other'
    check (reason in ('defective', 'damaged', 'wrong_item', 'not_as_described', 'late', 'changed_mind', 'other')),
  -- What the customer said, in their own words, kept as written.
  note text,
  -- What the customer gets back. Null until the merchant decides it; never guessed from the order total,
  -- because a partial return is the normal case.
  amount numeric(12, 2) check (amount is null or amount >= 0),
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  received_at timestamptz,
  refunded_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists store_returns_workspace_idx on store_returns (workspace_id, created_at desc);
create index if not exists store_returns_order_idx on store_returns (order_id);
create index if not exists store_returns_open_idx on store_returns (workspace_id)
  where status in ('requested', 'approved');

create table if not exists store_return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references store_returns(id) on delete cascade,
  product_id uuid references store_products(id) on delete set null,
  variant_id uuid references store_variants(id) on delete set null,
  -- The name the customer reads on the return, copied so a rename does not rewrite history.
  title text not null,
  quantity integer not null check (quantity > 0),
  -- A wrong size goes back on the shelf; a broken piece does not.
  restock boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists store_return_items_return_idx on store_return_items (return_id);

alter table store_returns enable row level security;
alter table store_return_items enable row level security;

drop policy if exists store_returns_read on store_returns;
create policy store_returns_read on store_returns for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists store_returns_insert on store_returns;
create policy store_returns_insert on store_returns for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists store_returns_update on store_returns;
create policy store_returns_update on store_returns for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

-- No delete policy: a return is a record of money and stock. A mistake is corrected by moving it forward
-- or by a new return, not by making the row disappear.

drop policy if exists store_return_items_read on store_return_items;
create policy store_return_items_read on store_return_items for select to authenticated
  using (exists (
    select 1 from store_returns r
     where r.id = store_return_items.return_id and is_workspace_member(r.workspace_id)
  ));

drop policy if exists store_return_items_write on store_return_items;
create policy store_return_items_write on store_return_items for all to authenticated
  using (exists (
    select 1 from store_returns r
     where r.id = store_return_items.return_id and is_workspace_editor(r.workspace_id)
  ))
  with check (exists (
    select 1 from store_returns r
     where r.id = store_return_items.return_id and is_workspace_editor(r.workspace_id)
  ));

grant select, insert, update on store_returns to authenticated;
grant select, insert, update, delete on store_return_items to authenticated;

-- One step forward, with the restock it carries.
create or replace function store_return_set_status(p_return uuid, p_status text)
returns store_returns
language plpgsql
security definer
set search_path = public
as $fn$
declare
  r store_returns;
  step integer;
  target integer;
  line record;
begin
  select * into r from store_returns where id = p_return;
  if not found then
    raise exception 'return_not_found';
  end if;
  if not is_workspace_editor(r.workspace_id) then
    raise exception 'not_allowed';
  end if;

  step := case r.status
    when 'requested' then 1 when 'approved' then 2 when 'received' then 3 when 'refunded' then 4 else 0 end;
  target := case p_status
    when 'requested' then 1 when 'approved' then 2 when 'received' then 3 when 'refunded' then 4 else 0 end;

  if target = 0 then
    raise exception 'unknown_status';
  end if;
  if target < step then
    raise exception 'status_goes_forward_only';
  end if;

  -- The shelf comes back first, then the state says so: the other order would leave a return that reads
  -- «مستلم» with the pieces missing from stock.
  if target >= 3 and step < 3 then
    for line in
      select variant_id, quantity from store_return_items
       where return_id = p_return and restock and variant_id is not null
    loop
      update store_variants
         set stock = stock + line.quantity
       where id = line.variant_id and stock is not null;
      -- The piece is back on the shelf, so the ledger says why. A count that moved with no row behind it
      -- is a number nobody can explain at the end of the month.
      if found then
        insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
        values (r.workspace_id, line.variant_id, line.quantity, 'return', r.order_id);
      end if;
    end loop;
  end if;

  update store_returns set
    status = p_status,
    approved_at = case when p_status = 'approved' and approved_at is null then now() else approved_at end,
    received_at = case when p_status = 'received' and received_at is null then now() else received_at end,
    refunded_at = case when p_status = 'refunded' and refunded_at is null then now() else refunded_at end
  where id = p_return
  returning * into r;

  return r;
end;
$fn$;

grant execute on function store_return_set_status(uuid, text) to authenticated;

commit;
