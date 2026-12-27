-- A short number typed into the search box means one thing: the order number.
--
-- 0084 made the order number searchable, but the other conditions still ran alongside it, so typing
-- «9» also returned every order whose phone, address or offer happened to contain a 9 — order #10 came
-- back because its customer's number is 01099999999. The desk typed a number to find one order, and got
-- a list.
--
-- This makes the rule explicit: a query that is nothing but digits, up to nine of them, searches the
-- order number and nothing else. Longer digit strings are phone numbers (an Egyptian mobile is eleven
-- digits), and those keep searching the customer's fields the way they always did. A query with any
-- letter in it is unchanged.
begin;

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
  ), typed as (
    select
      regexp_replace(coalesce(p_search, ''), '[^0-9]', '', 'g') as digits,
      coalesce(p_search, '') as raw
  ), searched as (
    select f.* from filtered f, typed t
    where t.raw = ''
      or (
        case
          -- «#9», «9»: the order number, compared whole, and nothing else.
          when t.digits <> '' and length(t.digits) <= 9
            then f.order_no = t.digits::bigint
          -- A longer run of digits is a phone number, and a query with letters is a name, an address
          -- or an offer: both keep the search they had.
          else
            f.name ilike '%' || t.raw || '%'
            or f.phone ilike '%' || t.raw || '%'
            or f.address ilike '%' || t.raw || '%'
            or coalesce(f.bundle, '') ilike '%' || t.raw || '%'
        end
      )
  )
  select json_build_object(
    'total', (select count(*) from searched),
    'rows', (select coalesce(json_agg(t), '[]'::json) from (
      select * from searched order by created_at desc limit greatest(p_limit, 1) offset greatest(p_offset, 0)
    ) t)
  );
$$;

commit;
