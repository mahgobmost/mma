-- A short number typed into the search box means one thing: the order number.
--
-- 0084 made the order number searchable, but the other conditions still ran alongside it, so typing
-- «9» also returned every order whose phone, address or offer happened to contain a 9 — order #10 came
-- back because its customer's number is 01099999999. The desk typed a number to find one order, and got
-- a list.
--
-- This makes the rule explicit and narrow: only a query that is *nothing but* a number — optionally
-- with a leading «#», one to nine digits, after trimming spaces — searches the order number, and then
-- it searches only the order number. Everything else keeps the search it had:
--   · «#9», «9»        → order 9, and nothing else
--   · «01099999999»    → the customer fields, as before (ten-plus digits is a phone, not an order)
--   · «abc1», «9 ش»    → the customer fields, as before (a mixed query is not an order number)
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
    select btrim(coalesce(p_search, '')) as raw
  ), searched as (
    select f.* from filtered f, typed t
    where t.raw = ''
      or (
        case
          -- The whole query is one order number: «#9» or «9», nothing else in it.
          when t.raw ~ '^#?[0-9]{1,9}$'
            then f.order_no = regexp_replace(t.raw, '[^0-9]', '', 'g')::bigint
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
