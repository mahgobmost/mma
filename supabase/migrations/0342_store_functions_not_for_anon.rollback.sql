-- ترجيع 0342: الدوال الأربعة ترجع مفتوحة لـPUBLIC زي ما كانت.
begin;

grant execute on function public.store_rules(uuid) to public;
grant execute on function public.store_shipping_rules(uuid) to public;
grant execute on function public.store_shipping_rates(uuid) to public;
grant execute on function public.workspace_has_storefront(uuid) to public;

commit;
