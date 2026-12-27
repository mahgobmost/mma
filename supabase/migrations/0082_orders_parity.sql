-- The orders desk reads like the platform the owner already sells on, so the row needs the two
-- dimensions that desk shows per order, and the five facts its detail page puts beside the customer.
--
-- What this adds, in order:
--   1. `payment_status` — the money side of an order, separate from where the parcel is. The old
--      screen could only say "under review"; a COD desk needs "under review" and "cash not collected"
--      as two facts, because the second one is what the courier owes.
--   2. `viewed_at` — the reference marks a row «جديد» until someone opens it and «تمت المشاهدة»
--      after. That is a fact about the desk, not about the order, so it gets its own column.
--   3. the attribution the detail page prints: campaign source and name, the visitor's country, and
--      the session that produced the order (where the visit came from, how long it took, how many
--      sessions). Every one of them is nullable: an order taken before today has no session, and the
--      screen says «مش متسجل» rather than inventing one.
--   4. a delete policy for the workspace's own members — the reference's bulk delete, and the row
--      stays scoped to the workspace by the same membership predicate as read and update.
--
-- Nothing is backfilled. An order that never had a payment state is «في انتظار الدفع», which is what
-- the default says and what a COD order means until cash arrives.
begin;

alter table landing_orders add column if not exists payment_status text not null default 'unpaid';
alter table landing_orders add column if not exists viewed_at timestamptz;
alter table landing_orders add column if not exists ip_country text;
alter table landing_orders add column if not exists ip text;
alter table landing_orders add column if not exists notes_shared boolean not null default false;
alter table landing_orders add column if not exists campaign_source text;
alter table landing_orders add column if not exists campaign_name text;
alter table landing_orders add column if not exists session_source text;
alter table landing_orders add column if not exists session_seconds int;
alter table landing_orders add column if not exists sessions int;
alter table landing_orders add column if not exists first_seen_at timestamptz;

-- The five payment states the reference names. A value outside them is refused at the database, so
-- a typo cannot create a sixth state that no tab will ever show.
alter table landing_orders drop constraint if exists landing_orders_payment_status_check;
alter table landing_orders add constraint landing_orders_payment_status_check
  check (payment_status in ('unpaid', 'paid', 'payment_failed', 'refund_pending', 'refunded'));

create index if not exists landing_orders_payment_idx on landing_orders (workspace_id, payment_status);

drop policy if exists landing_orders_delete on landing_orders;
create policy landing_orders_delete on landing_orders for delete to authenticated
  using (
    workspace_id is not null
    and exists (
      select 1 from memberships m
      where m.workspace_id = landing_orders.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );


-- The order number the desk calls it by. The reference prints a short sequential number beside every
-- row («#4820»); a uuid is not a number a person can say on the phone. So each workspace numbers its
-- own orders from 1, oldest first, and a new order takes the next one under a lock on that workspace
-- so two orders landing together cannot take the same number.

alter table landing_orders add column if not exists order_no bigint;

with numbered as (
  select id, row_number() over (partition by workspace_id order by created_at, id) as rn
  from landing_orders
  where order_no is null and workspace_id is not null
)
update landing_orders o set order_no = n.rn from numbered n where o.id = n.id;

create unique index if not exists landing_orders_no_unique
  on landing_orders (workspace_id, order_no) where order_no is not null;

create or replace function landing_orders_set_no() returns trigger language plpgsql as $$
begin
  if new.order_no is null and new.workspace_id is not null then
    perform pg_advisory_xact_lock(hashtext(new.workspace_id::text));
    select coalesce(max(order_no), 0) + 1 into new.order_no
    from landing_orders where workspace_id = new.workspace_id;
  end if;
  return new;
end $$;

drop trigger if exists landing_orders_number on landing_orders;
create trigger landing_orders_number before insert on landing_orders
  for each row execute function landing_orders_set_no();

-- How this phone has behaved, which is what the reference's risk badge reads. A view, not a table:
-- the numbers are a read of the orders themselves and cannot drift from them.
create or replace view order_phone_history with (security_invoker = true) as
select
  workspace_id,
  phone,
  count(*) filter (where status = 'delivered') as delivered,
  count(*) filter (where status in ('returned', 'shipment_returned')) as returned,
  count(*) as total
from landing_orders
where workspace_id is not null
group by workspace_id, phone;

-- One page of the desk, filtered and numbered by the database. The screen asks for a tab and a
-- search; it gets the rows it may see (the view and this function are security-invoker, so the same
-- membership policy that guards the table guards them) and the total for the pager.
create or replace function orders_page(
  p_tab text default 'all',
  p_search text default '',
  p_limit int default 25,
  p_offset int default 0
) returns json language sql security invoker stable as $$
  with base as (
    select o.*,
      case
        when coalesce(h.delivered, 0) + coalesce(h.returned, 0) = 0 then 'new'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.7 then 'low'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.4 then 'moderate'
        else 'high'
      end as risk
    from landing_orders o
    left join order_phone_history h
      on h.workspace_id = o.workspace_id and h.phone = o.phone
  ), filtered as (
    select * from base
    where coalesce(p_tab, 'all') in ('', 'all')
      or (p_tab like 'status:%' and status = split_part(p_tab, ':', 2))
      or (p_tab like 'payment:%' and payment_status = split_part(p_tab, ':', 2))
      or (p_tab = 'risk:moderate' and risk = 'moderate')
      or (p_tab = 'risk:high' and risk = 'high')
  ), searched as (
    select * from filtered
    where coalesce(p_search, '') = ''
      or name ilike '%' || p_search || '%'
      or phone ilike '%' || p_search || '%'
      or address ilike '%' || p_search || '%'
      or coalesce(bundle, '') ilike '%' || p_search || '%'
  )
  select json_build_object(
    'total', (select count(*) from searched),
    'rows', (select coalesce(json_agg(t), '[]'::json) from (
      select * from searched order by created_at desc limit greatest(p_limit, 1) offset greatest(p_offset, 0)
    ) t)
  );
$$;

commit;
