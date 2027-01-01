-- 0269 rollback (لازم 0262 تفضل متطبقة عشان workspace_has_storefront)
begin;
drop policy if exists store_reviews_anon_insert on public.store_reviews;
revoke insert on public.store_reviews from anon;
drop function if exists public.order_has_product(uuid, uuid, uuid);
commit;
