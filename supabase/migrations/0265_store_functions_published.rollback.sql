-- 0265 rollback: رجوع الدوال التلاتة لنسخهم القديمة

begin;

create or replace function public.store_rules(p_ws uuid)
returns table(cod_fee numeric, free_over numeric)
language sql
security definer
set search_path to 'public'
as $function$
  select r.cod_fee, r.free_over
    from public.store_rules r
   where r.workspace_id = p_ws;
$function$;

revoke all on function public.store_rules(uuid) from public;
grant execute on function public.store_rules(uuid) to anon, authenticated;

create or replace function public.store_shipping_rules(p_ws uuid)
returns table(free_over numeric, cod_fee numeric)
language sql
security definer
set search_path to 'public'
as $function$
  select r.free_over, r.cod_fee
    from public.store_shipping_rules r
   where r.workspace_id = p_ws
     and exists (
       select 1 from public.landing_pages p
        where p.workspace_id = p_ws
          and nullif(btrim(p.body->>'slug'), '') is not null
     );
$function$;

revoke all on function public.store_shipping_rules(uuid) from public;
grant execute on function public.store_shipping_rules(uuid) to anon, authenticated;

create or replace function public.store_shipping_rates(p_ws uuid)
returns table(governorate text, price numeric, is_free boolean)
language sql
security definer
set search_path to 'public'
as $function$
  select r.governorate, r.price, r.is_free
    from public.shipping_rates r
   where r.workspace_id = p_ws
     and exists (
       select 1 from public.landing_pages p
        where p.workspace_id = p_ws
          and nullif(btrim(p.body->>'slug'), '') is not null
     );
$function$;

revoke all on function public.store_shipping_rates(uuid) from public;
grant execute on function public.store_shipping_rates(uuid) to anon, authenticated;

commit;
