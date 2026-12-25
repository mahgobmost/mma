-- The order form on the landing page has to land somewhere. One row per submitted order, written
-- by anyone the page can reach, read only by the workspace's members.
begin;

create table if not exists landing_orders (
  id uuid primary key default gen_random_uuid(),
  landing_id uuid,
  name text not null,
  phone text not null,
  governorate text not null,
  address text not null,
  bundle text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create index if not exists landing_orders_created_idx on landing_orders (created_at desc);

alter table landing_orders enable row level security;

-- Anyone can place an order (that is the point of a public page), nobody can read them back
-- without being a member.
drop policy if exists landing_orders_insert on landing_orders;
create policy landing_orders_insert on landing_orders for insert to anon, authenticated with check (true);

drop policy if exists landing_orders_read on landing_orders;
create policy landing_orders_read on landing_orders for select to authenticated
  using (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null));

commit;
