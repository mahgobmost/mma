-- 0320: أثر على الجداول المالية والإدارية اللي كانت من غير سجل خالص.
-- shipping_rates (705) · store_shipping_rules (20) · coupon_redemptions (16) ·
-- workspace_invites (5) · workspaces (34) · product_costs (3)

-- (أ) تصحيحان في دالة السجل: المساحة نفسها مالهاش عمود workspace_id،
--     وقواعد الشحن مالهاش عمود id — فالسطر كان هيطلع بمرجع فاضي.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_new      jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_old      jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_ws       uuid;
  v_org      uuid;
  v_id       text;
  v_before   jsonb;
  v_after    jsonb;
begin
  v_ws  := coalesce((v_new->>'workspace_id')::uuid, (v_old->>'workspace_id')::uuid);
  v_org := coalesce((v_new->>'organization_id')::uuid, (v_old->>'organization_id')::uuid);
  v_id  := coalesce(v_new->>'id', v_old->>'id');
  -- 0319: سطر الأوردر بيشاور على الأوردر
  if tg_table_name = 'landing_order_items' then
    v_id := coalesce(v_new->>'order_id', v_old->>'order_id', v_id);
  end if;
  -- 0320: المساحة نفسها — الـworkspace_id هو الـid
  if tg_table_name = 'workspaces' then
    v_ws := coalesce((v_new->>'id')::uuid, (v_old->>'id')::uuid);
  end if;
  -- 0320: قواعد الشحن مفتاحها workspace_id
  if tg_table_name = 'store_shipping_rules' then
    v_id := coalesce(v_new->>'workspace_id', v_old->>'workspace_id', v_id);
  end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, v) into v_before
      from jsonb_each(v_old) e(k, v)
     where v_new->k is distinct from v;
    select jsonb_object_agg(k, v) into v_after
      from jsonb_each(v_new) e(k, v)
     where v_old->k is distinct from v;
    if tg_table_name = 'landing_pages' then
      if v_before ? 'body' then
        v_before := (v_before - 'body') || jsonb_build_object('body_len', length(v_old->>'body'));
      end if;
      if v_after ? 'body' then
        v_after := (v_after - 'body') || jsonb_build_object('body_len', length(v_new->>'body'));
      end if;
    end if;
    v_before := v_before - 'updated_at' - 'version';
    v_after  := v_after  - 'updated_at' - 'version';
    if v_before is null or v_before = '{}'::jsonb then v_before := null; end if;
    if v_after  is null or v_after  = '{}'::jsonb then v_after  := null; end if;
    if v_before is null and v_after is null then
      return null;
    end if;
  else
    v_before := v_old;
    v_after  := v_new;
  end if;
  insert into public.audit_log (workspace_id, organization_id, actor_id, action, entity, entity_id, before, after)
  values (v_ws, v_org, auth.uid(), lower(tg_op), tg_table_name, v_id, v_before, v_after);
  return null;
end;
$function$;

-- (ب) الست triggers
drop trigger if exists audit_shipping_rates on public.shipping_rates;
create trigger audit_shipping_rates after insert or update or delete on public.shipping_rates
  for each row execute function public.audit_row_change();

drop trigger if exists audit_store_shipping_rules on public.store_shipping_rules;
create trigger audit_store_shipping_rules after insert or update or delete on public.store_shipping_rules
  for each row execute function public.audit_row_change();

drop trigger if exists audit_coupon_redemptions on public.coupon_redemptions;
create trigger audit_coupon_redemptions after insert or update or delete on public.coupon_redemptions
  for each row execute function public.audit_row_change();

drop trigger if exists audit_workspace_invites on public.workspace_invites;
create trigger audit_workspace_invites after insert or update or delete on public.workspace_invites
  for each row execute function public.audit_row_change();

drop trigger if exists audit_workspaces on public.workspaces;
create trigger audit_workspaces after insert or update or delete on public.workspaces
  for each row execute function public.audit_row_change();

drop trigger if exists audit_product_costs on public.product_costs;
create trigger audit_product_costs after insert or update or delete on public.product_costs
  for each row execute function public.audit_row_change();
