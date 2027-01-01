-- 0262: سياسة إدخال السلات — «متجر منشور» بدل «أي متجر»
-- قرار صاحب المنتج (بند ١): أي كتابة سلة من زائر لازم تكون على متجر منشور فعلاً.
-- ملاحظة مهمة: workspace_has_published_store() بتشوف body->>'html' — وده مسار /l/ مش /s/.
--   الستورفرنت بيشتغل على /s/[slug] اللي بيتولد من slug + body.options (زي ما 0240 في cart_update).
--   فلو استخدمنا workspace_has_published_store هيقفل السلة على متاجر /s/. عشان كده عملت
--   workspace_has_storefront() بنفس تعريف «منشور» اللي في cart_update بالحرف.

begin;

create or replace function public.workspace_has_storefront(p_ws uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from public.landing_pages p
     where p.workspace_id = p_ws
       and p.slug is not null
       and coalesce(jsonb_typeof(p.body->'options'), 'missing') = 'object'
  )
$function$;

revoke all on function public.workspace_has_storefront(uuid) from public;
grant execute on function public.workspace_has_storefront(uuid) to anon, authenticated;

drop policy if exists store_carts_shopper_insert on public.store_carts;

create policy store_carts_shopper_insert on public.store_carts
  for insert to anon, authenticated
  with check (
    workspace_id is not null
    and store_id is not null
    and recovered_order_id is null
    and public.workspace_has_storefront(workspace_id)
    and public.landing_page_belongs(store_id, workspace_id)
  );

commit;
