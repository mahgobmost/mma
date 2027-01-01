-- 0262 rollback: رجوع سياسة السلات لنسختها القديمة ومسح الدالة المساعدة
-- تنبيه: لو 0265 متطبقة، لازم ترجّعها الأول (هي بتستخدم workspace_has_storefront).

begin;

drop policy if exists store_carts_shopper_insert on public.store_carts;

create policy store_carts_shopper_insert on public.store_carts
  for insert to anon, authenticated
  with check (
    workspace_id is not null
    and store_id is not null
    and public.workspace_has_store(workspace_id)
    and public.landing_page_belongs(store_id, workspace_id)
  );

drop function if exists public.workspace_has_storefront(uuid);

commit;
