-- A number the desk does not want to serve, and an order the desk says is junk — two flags, not two
-- deletions.
--
-- The customer card in the reference has «الإبلاغ إنه spam» and «حظر رقم العميل». Both are things a
-- COD desk says about a customer, not things it does to the order: nothing here cancels an order,
-- deletes one, refuses a new one, or moves its status. A block is a fact the screens read, and the
-- order keeps its history.
--
-- What this adds, in order:
--   1. `spam_at` / `spam_by` on the order — the desk's own report about that one order, with who said
--      it and when. Nullable, and null means nobody reported it.
--   2. `blocked_phones` — the blocklist, scoped to a workspace by the same membership predicate the
--      orders use, one row per number. A reason and the order it came from are kept so the desk can
--      explain the block later; neither is required.
--   3. `normalized_phone` — one way to compare two spellings of the same number (`0100…`, `+20100…`,
--      `20100…`), used by the blocklist and by `orders_page`. Ten digits, no punctuation.
--   4. `orders_page` again, with a `blocked` flag per row. The flag is computed when the page is read,
--      so an order placed after the block carries it too, and an order from before the block carries
--      it as well — without writing anything onto either row.
--
-- Nothing is backfilled: no order is spam until someone says so, and no number is blocked until
-- someone blocks it.
begin;

alter table landing_orders add column if not exists spam_at timestamptz;
alter table landing_orders add column if not exists spam_by uuid references auth.users(id);

create table if not exists blocked_phones (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  phone text not null,
  reason text,
  source_order_id uuid references landing_orders(id) on delete set null,
  blocked_by uuid references auth.users(id),
  blocked_at timestamptz not null default now()
);

create unique index if not exists blocked_phones_unique on blocked_phones (workspace_id, phone);
create index if not exists blocked_phones_ws_idx on blocked_phones (workspace_id, blocked_at desc);

alter table blocked_phones enable row level security;

-- Read, add and remove — all three inside the caller's own workspace, and nothing across workspaces.
-- Removing a block is a delete on this table only; it touches no order.
drop policy if exists blocked_phones_read on blocked_phones;
create policy blocked_phones_read on blocked_phones for select to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = blocked_phones.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists blocked_phones_insert on blocked_phones;
create policy blocked_phones_insert on blocked_phones for insert to authenticated
  with check (
    exists (
      select 1 from memberships m
      where m.workspace_id = blocked_phones.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
    and (blocked_by is null or blocked_by = auth.uid())
  );

drop policy if exists blocked_phones_delete on blocked_phones;
create policy blocked_phones_delete on blocked_phones for delete to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = blocked_phones.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

-- Two spellings of the same number are the same number. Ten digits is what an Egyptian mobile number
-- carries after the country code and the leading zero are gone, and it is what the blocklist stores.
create or replace function normalized_phone(raw text) returns text language sql immutable as $$
  select right(regexp_replace(coalesce(raw, ''), '[^0-9]', '', 'g'), 10);
$$;

-- The desk's page, now carrying the two flags the customer card sets. Same filters, same pager, same
-- scoping as 0082; the only addition is `blocked` and `spam_at`, both read from the rows themselves.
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
      end as risk,
      exists (
        select 1 from blocked_phones b
        where b.workspace_id = o.workspace_id
          and normalized_phone(b.phone) = normalized_phone(o.phone)
      ) as blocked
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
