-- 0271: sales_report — مفتاحين جداد: refunded و net
-- قرار صاحب المنتج: revenue يفضل إجمالي زي ما هو، ونضيف:
--   refunded = مجموع المرتجعات المستردة (status='refunded') على أوردرات غير ملغية وغير مؤرشفة
--   net      = revenue − refunded
-- نفس الفلترة القديمة بالحرف: scoped = مش مؤرشف · paid = مش ملغي.

begin;

create or replace function public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone)
returns jsonb
language plpgsql
set search_path to 'public'
as $function$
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
      'average', (select case when count(*) = 0 then null else round(avg(total)) end from paid where total is not null),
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

revoke all on function public.sales_report(uuid, timestamp with time zone, timestamp with time zone) from public, anon;
grant execute on function public.sales_report(uuid, timestamp with time zone, timestamp with time zone) to authenticated;

commit;
