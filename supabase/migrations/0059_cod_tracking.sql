-- COD tracking: an order's life, written on the row it belongs to.
--
-- Before this, an order was born `new` and stayed `new`: the page could insert, a member could read,
-- and nobody could move it. A delivery rate measured over rows that never change is not a rate, it
-- is the number one. So the timestamps each move writes, the courier's attempt count, and the
-- permission to make the move are all added here.
--
-- Nothing is backfilled: an older row keeps null timestamps, and the report says so instead of
-- inventing the date it probably moved on.
begin;

alter table landing_orders add column if not exists confirmed_at timestamptz;
alter table landing_orders add column if not exists shipped_at timestamptz;
alter table landing_orders add column if not exists delivered_at timestamptz;
alter table landing_orders add column if not exists returned_at timestamptz;
alter table landing_orders add column if not exists cancelled_at timestamptz;
alter table landing_orders add column if not exists ship_attempts int not null default 0;
alter table landing_orders add column if not exists courier text;
alter table landing_orders add column if not exists cod_collected int;

create index if not exists landing_orders_status_idx on landing_orders (status, created_at desc);

-- The order table has no workspace column of its own, so the update rule mirrors the read rule
-- exactly: a signed-in member of a live membership. Widening it beyond the read rule would let a
-- caller change rows they cannot see, which is worse than the gap it closes.
drop policy if exists landing_orders_update on landing_orders;
create policy landing_orders_update on landing_orders for update to authenticated
  using (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null))
  with check (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null));

commit;
