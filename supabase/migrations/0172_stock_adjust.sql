-- 0172_stock_adjust.sql
-- دالة واحدة لتعديل المخزون: تحدّد الستوك، وتكتب حركة واحدة بالسبب اللي المستخدم اختاره.
--
-- المشكلة اللي بتحلها: راوت `/api/inventory/adjust` بيعدّل الستوك (فتريجر `stock_adjustment_ledger`
-- بيكتب حركة `adjustment`)، وبعدين بيحاول يكتب حركة تانية بإيده — فـRLS بيرفضها (مفيش INSERT policy
-- على `stock_movements`) والراوت بيقول للمستخدم «الحركة ماتسجلتش» وهي متسجّلة. يعني حركة زيادة ورسالة كذب.
--
-- الدالة دي بتعمل الاتنين في مكان واحد وبحركة واحدة:
--   • `security definer` — الراوت مالوش دعوة يكتب في الدفتر بنفسه.
--   • بتتحقق من العضوية بنفسها (`is_workspace_editor`) — مش بتثق في اللي بينادي.
--   • `set_config('app.stock_ledger','on')` **قبل** أي تعديل — عشان التريجر مايكتبش `adjustment`
--     جنب الحركة المخصّصة. لو الشرط ده اتشال، كل تعديل بيكتب حركتين.
--   • بترفض أي تعديل بيوصّل الستوك لأقل من صفر.
--   • بترجّع الرصيد القديم والجديد، فالراوت يقول رقم حقيقي مش تخمين.
--
-- ملاحظة على `reason`: العمود عليه CHECK بثمان قيم (`sale · oversold · return · restock · cancelled ·
-- returned · adjustment · correction`). فاختيار المستخدم الحر («جرد» · «تلف» · «مرتجع من مخزن»)
-- بيتخزّن في `note`، والـ`reason` بيفضل `adjustment` أو `correction`. تغيير القيم ده قرار تاني.
begin;

create or replace function public.stock_adjust(
  p_workspace uuid,
  p_product   uuid,
  p_variant   uuid,
  p_delta     integer,
  p_reason    text default 'adjustment',
  p_note      text default null
)
returns table (old_stock integer, new_stock integer)
language plpgsql
security definer
set search_path to 'public'
as $fn$
declare
  v_old integer;
  v_new integer;
  v_ws  uuid;
  v_reason text := coalesce(nullif(btrim(p_reason), ''), 'adjustment');
begin
  if p_delta is null or p_delta = 0 then
    raise exception 'delta_required';
  end if;

  if p_workspace is null or not public.is_workspace_editor(p_workspace) then
    raise exception 'not_allowed';
  end if;

  if v_reason not in ('sale','oversold','return','restock','cancelled','returned','adjustment','correction') then
    raise exception 'reason_not_allowed: % (allowed: sale, oversold, return, restock, cancelled, returned, adjustment, correction)', v_reason;
  end if;

  -- من هنا التريجر مايكتبش حركة تانية.
  perform set_config('app.stock_ledger', 'on', true);

  if p_variant is not null then
    select v.stock, v.workspace_id into v_old, v_ws
      from public.store_variants v
     where v.id = p_variant and v.product_id = p_product
     for update;
    if not found then raise exception 'variant_not_found'; end if;
    if v_ws <> p_workspace then raise exception 'workspace_mismatch'; end if;

    v_new := coalesce(v_old, 0) + p_delta;
    if v_new < 0 then
      raise exception 'stock_below_zero: % -> %', coalesce(v_old, 0), v_new;
    end if;

    update public.store_variants set stock = v_new where id = p_variant;
    insert into public.stock_movements (workspace_id, product_id, variant_id, delta, reason, note)
    values (p_workspace, p_product, p_variant, p_delta, v_reason, p_note);
  else
    select p.stock into v_old
      from public.store_products p
     where p.id = p_product and p.workspace_id = p_workspace
     for update;
    if not found then raise exception 'product_not_found'; end if;

    v_new := coalesce(v_old, 0) + p_delta;
    if v_new < 0 then
      raise exception 'stock_below_zero: % -> %', coalesce(v_old, 0), v_new;
    end if;

    update public.store_products set stock = v_new where id = p_product;
    insert into public.stock_movements (workspace_id, product_id, variant_id, delta, reason, note)
    values (p_workspace, p_product, null, p_delta, v_reason, p_note);
  end if;

  return query select coalesce(v_old, 0), v_new;
end $fn$;

revoke execute on function public.stock_adjust(uuid, uuid, uuid, integer, text, text) from public, anon;
grant execute on function public.stock_adjust(uuid, uuid, uuid, integer, text, text) to authenticated, service_role;

commit;
