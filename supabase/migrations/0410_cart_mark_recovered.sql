-- 0410: السلة اللي بقى لها أوردر بتتعلم إنها «رجعت أوردر».
--
-- العيب المقيس: العمود `store_carts.recovered_order_id` موجود من `0100` وفيه تريجر بيقراه، وشاشة
-- `/carts` فيها فلتر «رجعت أوردر» بيقراه — **ومفيش أي كاتب**. فسلة عميلة اشتريت فعلاً (أوردر #92)
-- فضلت `recovered_order_id: null`، والفلتر رجع صفر للأبد.
--
-- الشكل: الدالة بتتندى من مسار الأوردر بعد ما الأوردر يتسجل، ومفتاحها **توكن السلة** — نفس التوكن اللي
-- المتصفح عمله مرة واحدة وبيكتب بيه `cart_update`. مفيش قراية صفوف هنا (الزائر المجهول مالوش قراية على
-- `store_carts`)، والقيد إن الأوردر نفسه تابع لنفس المساحة، والصف اللي اتعلم خلاص مايتغيّرش.
begin;

create or replace function public.cart_mark_recovered(p_token text, p_order uuid, p_workspace uuid, p_store uuid default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  hit integer := 0;
begin
  if p_token is null or length(btrim(p_token)) = 0 then
    return false;
  end if;
  if p_order is null or p_workspace is null then
    return false;
  end if;
  -- الأوردر لازم يكون تابع للمساحة نفسها، وإلا أي توكن يقدر يعلّم سلة بأوردر مساحة تانية.
  if not exists (select 1 from public.landing_orders o where o.id = p_order and o.workspace_id = p_workspace) then
    return false;
  end if;
  update public.store_carts c
     set recovered_order_id = p_order
   where c.token = btrim(p_token)
     and c.workspace_id = p_workspace
     and (p_store is null or c.store_id = p_store)
     and c.recovered_order_id is null;
  get diagnostics hit = row_count;
  return hit > 0;
end;
$$;

revoke all on function public.cart_mark_recovered(text, uuid, uuid, uuid) from public;
grant execute on function public.cart_mark_recovered(text, uuid, uuid, uuid) to anon, authenticated, service_role;

commit;
