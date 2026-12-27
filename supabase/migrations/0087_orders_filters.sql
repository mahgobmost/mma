-- The reference's «إضافة فلتر» button, doing what it does there: a panel with the order's state, the
-- money's state, and a date range, applied on top of the tab strip and the search box.
--
-- A tab answers «show me the orders that are under review»; a filter answers «and only the ones paid,
-- and only this week». They stack, and the screen shows a chip for each one so a list that looks empty
-- can always be explained.
--
-- The four new arguments default to null, which means "no filter": a caller that does not pass them
-- gets exactly the page it got from 0086. The old nine-argument function is dropped first — a defaulted
-- argument would otherwise leave two candidates for the same call and PostgREST would have to guess.
begin;

drop function if exists orders_page(text, text, int, int, text);

create or replace function orders_page(
  p_tab text default 'all',
  p_search text default '',
  p_limit int default 25,
  p_offset int default 0,
  p_sort text default 'desc',
  p_status text default null,
  p_payment text default null,
  p_from date default null,
  p_to date default null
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
    where (
        coalesce(p_tab, 'all') in ('', 'all')
        or (p_tab like 'status:%' and status = split_part(p_tab, ':', 2))
        or (p_tab like 'payment:%' and payment_status = split_part(p_tab, ':', 2))
        or (p_tab = 'risk:moderate' and risk = 'moderate')
        or (p_tab = 'risk:high' and risk = 'high')
      )
      -- The panel's filters. Each one is inert when it is null, so «no filter» is the old behaviour.
      and (p_status is null or status = p_status)
      and (p_payment is null or payment_status = p_payment)
      -- A day range is inclusive on both ends: the desk says «من ١٢ لـ٢٦», and both days belong to it.
      -- Compared as Cairo days, which is the day the desk means when it says a date.
      and (p_from is null or created_at >= (p_from::timestamp at time zone 'Africa/Cairo'))
      and (p_to is null or created_at < ((p_to + 1)::timestamp at time zone 'Africa/Cairo'))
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
      order by
        (case when p_sort = 'asc' then created_at end) asc nulls last,
        (case when p_sort = 'asc' then null else created_at end) desc nulls last
      limit greatest(p_limit, 1) offset greatest(p_offset, 0)
    ) t)
  );
$$;

commit;
