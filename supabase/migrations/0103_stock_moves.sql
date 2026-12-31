-- Stock that can be explained: every piece that left the shop has a row saying why.
--
-- Until now a variant carried a number and the order flow subtracted from it. That number was the
-- only record, so «the count says 4» could not be checked against anything — a miscount, a damaged
-- return and a sale all looked the same. This table is the ledger: the number on the product stays the
-- fast answer, and these rows are how it is proved.
begin;

-- A product without options still holds stock. Null keeps the current behaviour (the shop does not
-- count it), so nothing that sells today starts refusing orders.
alter table store_products add column if not exists stock integer check (stock is null or stock >= 0);
alter table store_products add column if not exists low_stock_at integer check (low_stock_at is null or low_stock_at >= 0);

create table if not exists store_stock_moves (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  product_id uuid not null references store_products(id) on delete cascade,
  variant_id uuid references store_variants(id) on delete set null,
  -- Signed on purpose: a sale is negative, a restock is positive, a correction is either.
  delta integer not null,
  reason text not null check (reason in ('order', 'restock', 'adjust', 'return', 'cancel')),
  order_id uuid references landing_orders(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists store_stock_moves_product_idx on store_stock_moves (product_id, created_at desc);
create index if not exists store_stock_moves_workspace_idx on store_stock_moves (workspace_id, created_at desc);
create index if not exists store_stock_moves_order_idx on store_stock_moves (order_id);

alter table store_stock_moves enable row level security;

-- The merchant reads her own shop's ledger. The shop's own checkout writes the sale row under the
-- shopper's anonymous session, which is the same session that just wrote the order.
drop policy if exists store_stock_moves_member_read on store_stock_moves;
create policy store_stock_moves_member_read on store_stock_moves for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists store_stock_moves_member_write on store_stock_moves;
create policy store_stock_moves_member_write on store_stock_moves for insert to authenticated
  with check (is_workspace_member(workspace_id));

drop policy if exists store_stock_moves_shopper_insert on store_stock_moves;
create policy store_stock_moves_shopper_insert on store_stock_moves for insert to anon
  with check (reason = 'order');

grant insert on table public.store_stock_moves to anon;

commit;
