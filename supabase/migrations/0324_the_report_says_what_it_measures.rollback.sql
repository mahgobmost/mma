-- 0324 rollback — نرجّع sales_report و v_store_uncollected لنسخة ما قبل 0324 بالحرف.
begin;

CREATE OR REPLACE FUNCTION public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if p_from is null or p_to is null or p_from >= p_to then
    raise exception 'invalid_period';
  end if;
  return (
    with scoped as (
      select o.id, o.status, o.total, o.governorate, o.created_at
      from public.landing_orders o
      where o.workspace_id = p_workspace
        and o.created_at >= p_from
        and o.created_at < p_to
        and o.archived_at is null
    ),
    paid as (select * from scoped where status <> 'cancelled'),
    refunds as (
      select coalesce(sum(r.amount), 0) as amt
      from public.store_returns r
      join paid p on p.id = r.order_id
      where r.status = 'refunded'
    )
    select jsonb_build_object(
      'orders', (select count(*) from scoped),
      'cancelled', (select count(*) from scoped where status = 'cancelled'),
      'withTotal', (select count(*) from paid where total is not null),
      'revenue', (select coalesce(sum(total), 0) from paid where total is not null),
      'refunded', (select amt from refunds),
      'net', (select coalesce(sum(total), 0) from paid where total is not null) - (select amt from refunds),
      'average', (select case when count(*) = 0 then null else round(avg(total), 2) end from paid where total is not null),
      'byDay', coalesce((
        select jsonb_agg(jsonb_build_object('day', day, 'orders', orders, 'revenue', revenue) order by day)
        from (select (created_at at time zone 'Africa/Cairo')::date as day, count(*) as orders,
                     coalesce(sum(total), 0) as revenue
              from paid group by 1) d), '[]'::jsonb),
      'byGovernorate', coalesce((
        select jsonb_agg(jsonb_build_object('governorate', governorate, 'orders', orders, 'revenue', revenue)
                         order by revenue desc, governorate)
        from (select coalesce(nullif(trim(governorate), ''), 'مش مسجّل') as governorate,
                     count(*) as orders, coalesce(sum(total), 0) as revenue
              from paid group by 1) g), '[]'::jsonb),
      'byStatus', coalesce((
        select jsonb_agg(jsonb_build_object('status', status, 'orders', orders) order by orders desc)
        from (select status, count(*) as orders from scoped group by 1) s), '[]'::jsonb)
    )
  );
end;
$function$;

create or replace view public.v_store_uncollected with (security_invoker = true) as  SELECT o.workspace_id,
    o.id AS order_id,
    o.order_no,
    o.name AS customer_name,
    o.phone,
    o.governorate,
    o.total,
    COALESCE(o.cod_collected, 0::numeric) AS collected,
    COALESCE(r.refunded, 0::numeric) AS refunded,
    GREATEST(o.total - COALESCE(o.cod_collected, 0::numeric) - COALESCE(r.refunded, 0::numeric), 0::numeric) AS owed,
    o.delivered_at,
    CURRENT_DATE - o.delivered_at::date AS days_since_delivery
   FROM landing_orders o
     LEFT JOIN ( SELECT store_returns.order_id,
            sum(store_returns.amount) FILTER (WHERE store_returns.status = 'refunded'::text) AS refunded
           FROM store_returns
          GROUP BY store_returns.order_id) r ON r.order_id = o.id
  WHERE o.status = 'delivered'::text AND o.payment_status <> 'paid'::text AND o.delivered_at IS NOT NULL AND GREATEST(o.total - COALESCE(o.cod_collected, 0::numeric) - COALESCE(r.refunded, 0::numeric), 0::numeric) > 0::numeric;;

revoke all on public.v_store_uncollected from anon;
grant select on public.v_store_uncollected to authenticated;

commit;
