-- Segments: a saved question about customers, answered from their orders.
--
-- The shop can already list customers and sort them. What it cannot do is keep a question — «العملاء اللي
-- اشتروا أكتر من مرة واللي في القاهرة» — and open it tomorrow without rebuilding the filter by hand. A
-- segment is that question, saved by name.
--
-- Four filters, and each one is a column rather than a JSON blob: a saved filter that is a document can
-- only be read by the code that wrote it, while four columns are readable in the database, in a report and
-- by whoever comes next. Null means «this filter is not part of the question», which is not the same as
-- zero: a segment with `min_orders = null` asks for everyone, one with `min_orders = 2` asks for repeat
-- buyers.
--
-- The members are not stored. A saved list of customers is wrong the moment the next order arrives, so the
-- segment stores the question and `customer_segment_members` answers it against the orders that exist now.
begin;

create table if not exists customer_segments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  -- «اشترى أكتر من مرة» is min_orders = 2; «أكتر شراءً» is a segment sorted by what each customer spent.
  min_orders integer check (min_orders is null or min_orders >= 1),
  min_spend numeric(12, 2) check (min_spend is null or min_spend >= 0),
  -- Where they live. Null asks about every governorate.
  governorate text,
  -- «آخر أوردر» within this many days. Null asks about every order ever placed.
  last_order_days integer check (last_order_days is null or last_order_days >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One name per question inside a workspace: two segments called «أحسن العملاء» with different filters is a
-- report nobody can cite.
create unique index if not exists customer_segments_name_idx on customer_segments (workspace_id, lower(name));
create index if not exists customer_segments_ws_idx on customer_segments (workspace_id, created_at desc);

alter table customer_segments enable row level security;

drop policy if exists customer_segments_read on customer_segments;
create policy customer_segments_read on customer_segments for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists customer_segments_insert on customer_segments;
create policy customer_segments_insert on customer_segments for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists customer_segments_update on customer_segments;
create policy customer_segments_update on customer_segments for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists customer_segments_delete on customer_segments;
create policy customer_segments_delete on customer_segments for delete to authenticated
  using (is_workspace_editor(workspace_id));

grant select, insert, update, delete on customer_segments to authenticated;

-- The answer, asked fresh every time.
--
-- One row per phone: how many orders it placed, what it spent, when it last ordered and where it lives
-- now. A cancelled order is not a purchase, so it is left out of every count and every sum — the same rule
-- the orders screen follows, so a segment cannot disagree with the desk about a customer's value.
create or replace function customer_segment_members(p_segment uuid)
returns table (phone text, name text, orders integer, spend numeric, last_order_at timestamptz, governorate text)
language sql
stable
security invoker
set search_path = public
as $fn$
  with seg as (
    select * from customer_segments
     where id = p_segment and is_workspace_member(workspace_id)
  ),
  live as (
    select o.phone, o.name, o.governorate, o.total, o.created_at
      from landing_orders o
     where o.workspace_id = (select workspace_id from seg)
       and o.phone is not null
       and coalesce(o.status, '') <> 'cancelled'
  ),
  rolled as (
    select l.phone,
           max(l.name) as name,
           count(*)::int as orders,
           coalesce(sum(coalesce(l.total, 0)), 0)::numeric as spend,
           max(l.created_at) as last_order_at,
           (array_agg(l.governorate order by l.created_at desc))[1] as governorate
      from live l
     group by l.phone
  )
  select r.phone, r.name, r.orders, r.spend, r.last_order_at, r.governorate
    from rolled r, seg s
   where (s.min_orders is null or r.orders >= s.min_orders)
     and (s.min_spend is null or r.spend >= s.min_spend)
     and (s.governorate is null or r.governorate = s.governorate)
     and (s.last_order_days is null or r.last_order_at >= now() - make_interval(days => s.last_order_days))
   order by r.spend desc, r.orders desc;
$fn$;

grant execute on function customer_segment_members(uuid) to authenticated;

commit;
