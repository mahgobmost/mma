-- The waybill and its trail: an order that left the desk can say how, with whom, and what happened
-- since.
--
-- `0059` gave an order a status, a courier name and a timestamp per move. What it could not hold is
-- the number the courier hands back, or the history behind the current status: a row that says
-- «رجع» cannot say whether it was refused, unreachable, or wrong address, and the second call to the
-- customer is the most expensive thing a COD desk does.
--
-- What this adds, in order:
--   1. `waybill_no` and `waybill_at` on the order — the courier's own number, typed in by the desk,
--      and when it was recorded. A workspace cannot hold two orders under one waybill number: that is
--      how one parcel gets marked delivered twice;
--   2. `order_tracking_events` — one row per thing that happened to the parcel, scoped to the order's
--      workspace by the same membership predicate the order policies use. Read and insert only: an
--      event is a record of what happened, so nothing edits one after the fact;
--   3. nothing is backfilled. An order that moved before today keeps its status and gets no invented
--      history — the timeline starts at the first event written from now on.
begin;

alter table landing_orders add column if not exists waybill_no text;
alter table landing_orders add column if not exists waybill_at timestamptz;

create unique index if not exists landing_orders_waybill_unique
  on landing_orders (workspace_id, waybill_no)
  where waybill_no is not null;

create table if not exists order_tracking_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  order_id uuid not null references landing_orders(id) on delete cascade,
  status text,
  note text,
  happened_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists order_tracking_events_order_idx
  on order_tracking_events (order_id, happened_at desc);

alter table order_tracking_events enable row level security;

drop policy if exists order_tracking_read on order_tracking_events;
create policy order_tracking_read on order_tracking_events for select to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = order_tracking_events.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

-- The insert rule checks the membership and that the order really belongs to that workspace, so an
-- event cannot be filed against another tenant's parcel.
drop policy if exists order_tracking_write on order_tracking_events;
create policy order_tracking_write on order_tracking_events for insert to authenticated
  with check (
    exists (
      select 1 from memberships m
      where m.workspace_id = order_tracking_events.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
    and exists (
      select 1 from landing_orders o
      where o.id = order_tracking_events.order_id
        and o.workspace_id = order_tracking_events.workspace_id
    )
  );

commit;
