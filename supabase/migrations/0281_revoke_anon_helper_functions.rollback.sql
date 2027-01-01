begin;
grant execute on function public.landing_page_belongs(uuid, uuid)    to anon;
grant execute on function public.product_belongs(uuid, uuid)         to anon;
grant execute on function public.order_has_product(uuid, uuid, uuid) to anon;
grant execute on function public.workspace_has_store(uuid)           to anon;
commit;
