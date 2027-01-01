-- 0281: سحب anon من 4 دوال مساعدة (سحب بس — مفيش تغيير منطق أو داتا)
begin;
revoke execute on function public.landing_page_belongs(uuid, uuid)   from anon;
revoke execute on function public.product_belongs(uuid, uuid)        from anon;
revoke execute on function public.order_has_product(uuid, uuid, uuid) from anon;
revoke execute on function public.workspace_has_store(uuid)          from anon;
commit;
