-- rollback 0303: يشيل صلاحية التنفيذ اللي ادّاها للـanon. مفيش صف بيتلمس.
begin;

revoke execute on function public.workspace_has_storefront(uuid) from anon;
revoke execute on function public.order_has_product(uuid, uuid, uuid) from anon;
revoke execute on function public.landing_page_belongs(uuid, uuid) from anon;

commit;
