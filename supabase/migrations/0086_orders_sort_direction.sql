-- The date column sorts both ways, like the reference's.
--
-- The orders table was fixed to newest-first. The reference puts a sort control on «تاريخ الطلب» and
-- lets the desk flip it, which is the one thing a desk does when it wants to find the oldest order that
-- is still sitting in «تحت المراجعة». So the direction becomes a parameter, and the default stays
-- exactly what it was — newest first — so nothing changes for a caller that does not pass it.
--
-- The old four-argument function is dropped rather than left beside the new one: with a defaulted fifth
-- argument both would answer a four-argument call, and PostgREST would have to guess.
begin;

drop function if exists orders_page(text, text, int, int);

create or replace function orders_page(
  p_tab text default 'all',
  p_search text default '',
  p_limit int default 25,
  p_offset int default 0,
  p_sort text default 'desc'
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
      select * from searched
      -- One order of two keys rather than a dynamic string: `asc` sorts oldest first and leaves the
      -- other key null, and anything that is not `asc` keeps the newest-first order the desk had.
      order by
        (case when p_sort = 'asc' then created_at end) asc nulls last,
        (case when p_sort = 'asc' then null else created_at end) desc nulls last
      limit greatest(p_limit, 1) offset greatest(p_offset, 0)
    ) t)
  );
$$;

commit;
