-- rollback 0339: ترجيع orders_page لجسم 0276 بالحرف + حذف orders_page_risk.
begin;
-- rollback 0337 — نرجّع orders_page لنسخة 0276 بالحرف، ونشيل الفهرسين اللي اتضافوا.
--
-- النسخة دي هي نفس جسم الدالة اللي كان شغّال قبل 0337 (من 0276)، عشان الإرجاع يرجّع الشاشة لسلوكها
-- القديم بالظبط — أبطأ، بس هو اللي كان.



CREATE OR REPLACE FUNCTION public.orders_page(p_tab text DEFAULT 'all'::text, p_search text DEFAULT ''::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0, p_sort text DEFAULT 'desc'::text, p_status text DEFAULT NULL::text, p_payment text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_archived boolean DEFAULT false, p_workspace_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE sql
 STABLE
AS $function$
  with base as (
    select
      o.id, o.workspace_id, o.order_no, o.name, o.phone, o.governorate, o.address, o.bundle,
      o.status, o.payment_status, o.payment_method, o.total, o.shipping, o.cod_collected,
      o.quantity, o.unit_price, o.discount, o.coupon_code, o.notes, o.notes_shared, o.spam_at,
      o.spam_by, o.waybill_no, o.waybill_at, o.courier, o.created_at, o.viewed_at,
      o.confirmed_at, o.shipped_at, o.delivered_at, o.returned_at, o.cancelled_at,
      o.ship_attempts, o.archived_at, o.landing_id, o.product_id, o.variant_id, o.channel,
      o.fee, o.source, o.campaign_source, o.campaign_name, o.session_source,
      o.session_seconds, o.sessions, o.first_seen_at,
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
      on h.workspace_id = o.workspace_id and public.phone_key(h.phone) = public.phone_key(o.phone)
    where case when coalesce(p_archived, false) then o.archived_at is not null else o.archived_at is null end
      and (
        p_workspace_id is null
        or (o.workspace_id = p_workspace_id and public.is_workspace_member(p_workspace_id))
      )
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
      limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
    ) t)
  );
$function$

;

revoke all on function public.orders_page(text, text, integer, integer, text, text, text, date, date, boolean, uuid) from public, anon;
grant execute on function public.orders_page(text, text, integer, integer, text, text, text, date, date, boolean, uuid) to authenticated;

drop function if exists public.orders_page_risk(text, text, integer, integer, text, text, text, date, date, boolean, uuid);
commit;
