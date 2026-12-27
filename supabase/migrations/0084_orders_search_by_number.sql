-- The number the desk says out loud: «الأوردر #4820». Until now the search box only looked at the
-- customer's name, phone, address and offer, so typing the order number — the one thing everybody has
-- when they call about an order — found nothing.
--
-- This adds one condition to the search and nothing else: when what was typed is digits (with or
-- without the «#»), the order number is compared exactly. Exact, not «contains», so «9» finds #9 and
-- not #9, #19 and #90.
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
  ), searched as (
    select * from filtered
    where coalesce(p_search, '') = ''
      or name ilike '%' || p_search || '%'
      or phone ilike '%' || p_search || '%'
      or address ilike '%' || p_search || '%'
      or coalesce(bundle, '') ilike '%' || p_search || '%'
      -- «#4820» or «4820»: the order number itself, compared whole. A search with no digits in it
      -- never matches a number, so a name search cannot be swallowed by this line.
      or (
        regexp_replace(p_search, '[^0-9]', '', 'g') <> ''
        and order_no = nullif(regexp_replace(p_search, '[^0-9]', '', 'g'), '')::bigint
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
