-- 0269: التقييمات — الزائر يقدر يكتب تقييم، بس على منتج اشتراه فعلًا في نفس المساحة، ومتجر منشور
-- قرار صاحب المنتج: INSERT لـanon بشرط «متجر منشور». ضفت كمان شرط إن الأوردر يخص نفس المساحة
--   والمنتج يكون في الأوردر أو في بنوده — وإلا أي زائر يكتب تقييمات وهمية بأي order_id.
-- الحالة بتتولد 'pending' (مش 'published') عشان العميل ما ينشرش تقييمه بنفسه.
-- الشرط محتاج قراءة landing_orders/landing_order_items من جوه السياسة، وanon مالوش RLS عليهم،
--   فالحساب في دالة definer صغيرة (نفس نمط landing_page_belongs).

begin;

create or replace function public.order_has_product(p_order uuid, p_ws uuid, p_product uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1
      from public.landing_orders o
     where o.id = p_order
       and o.workspace_id = p_ws
       and (
         o.product_id = p_product
         or exists (
           select 1 from public.landing_order_items li
            where li.order_id = o.id and li.product_id = p_product
         )
       )
  )
$function$;

revoke all on function public.order_has_product(uuid, uuid, uuid) from public;
grant execute on function public.order_has_product(uuid, uuid, uuid) to anon, authenticated;

-- الصلاحية نفسها: anon مش عنده INSERT على الجدول أصلاً، فالسياسة لوحدها مش كفاية.
grant insert on public.store_reviews to anon;
grant insert on public.store_reviews to authenticated;

drop policy if exists store_reviews_anon_insert on public.store_reviews;

create policy store_reviews_anon_insert on public.store_reviews
  for insert to anon, authenticated
  with check (
    status = 'pending'
    and public.workspace_has_storefront(workspace_id)
    and public.order_has_product(order_id, workspace_id, product_id)
  );

commit;
