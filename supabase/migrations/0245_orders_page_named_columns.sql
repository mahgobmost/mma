-- 0245 (repo 0196) — `orders_page` names its columns instead of `o.*`.
--
-- Why: the function is `security invoker`, so it reads with the caller's privileges. When a column was
-- revoked from `authenticated`, `select o.*` inside it asked for that column too and the whole list failed
-- with 403 — for a column the list never used.
--
-- The builder's version listed 34 columns; this one lists every column the order row still has (ip and
-- ip_country left the table in 0244), so the response is byte-for-byte what the screen gets today — no field
-- disappears, and a future column-level revoke cannot take the list down again.
--
-- Rollback: /downloads/0245_orders_page_named_columns_rollback.sql (restores the live `select o.*` body)

-- أي عمود جديد يتضاف للقايمة يتكتب هنا بالاسم؛ مفيش نجمة ترجع للدالة تاني.

begin;

drop function if exists orders_page(text, text, int, int, text, text, text, date, date);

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
    select
      o.id, o.landing_id, o.name, o.phone, o.governorate, o.address, o.bundle, o.status, o.created_at, o.total, o.confirmed_at, o.shipped_at, o.delivered_at, o.returned_at, o.cancelled_at, o.ship_attempts, o.courier, o.cod_collected, o.workspace_id, o.notes, o.shipping, o.waybill_no, o.waybill_at, o.payment_status, o.viewed_at, o.notes_shared, o.campaign_source, o.campaign_name, o.session_source, o.session_seconds, o.sessions, o.first_seen_at, o.order_no, o.spam_at, o.spam_by, o.quantity, o.unit_price, o.source, o.variant_id, o.archived_at, o.payment_method, o.product_id, o.email, o.discount, o.coupon_code, o.fee, o.channel,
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
    where o.archived_at is null
  ), filtered as (
    select * from base
    where (
        coalesce(p_tab, 'all') in ('', 'all')
        or (p_tab like 'status:%' and status = split_part(p_tab, ':', 2))
        or (p_tab like 'payment:%' and payment_status = split_part(p_tab, ':', 2))
        or (p_tab = 'risk:moderate' and risk = 'moderate')
        or (p_tab = 'risk:high' and risk = 'high')
      )
      and (p_status is null or status = p_status)
      and (p_payment is null or payment_status = p_payment)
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

grant execute on function public.orders_page(text, text, int, int, text, text, text, date, date)
  to authenticated, service_role;

commit;
