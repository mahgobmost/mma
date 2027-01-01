-- 0265: دوال واجهة المتجر ما ترجّعش إعدادات مساحة غير منشورة
-- قرار صاحب المنتج (بند ٤): store_rules / store_shipping_rules / store_shipping_rates
--   لازم تشترط «متجر منشور» زي cart_update.
-- «منشور» = نفس تعريف 0240: صفحة ليها slug و body.options كائن — وده workspace_has_storefront() (0262).

begin;

create or replace function public.store_rules(p_ws uuid)
returns table(cod_fee numeric, free_over numeric)
language sql
security definer
set search_path to 'public'
as $function$
  select r.cod_fee, r.free_over
    from public.store_rules r
   where r.workspace_id = p_ws
     and public.workspace_has_storefront(p_ws)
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
     and public.workspace_has_storefront(p_ws)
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
     and public.workspace_has_storefront(p_ws)
$function$;

revoke all on function public.store_shipping_rates(uuid) from public;
grant execute on function public.store_shipping_rates(uuid) to anon, authenticated;

commit;
