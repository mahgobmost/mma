-- 0319: الأوردر بيتسجل من لحظة إنشائه، والفلوس المحصّلة بتتسجل لما تتغيّر.
-- المشكلة اللي اتثبتت بالتجربة:
--   1) trigger السجل على landing_orders كان AFTER UPDATE بشرط، و`cod_collected` مش في الشرط،
--      فنقص المحصّل من 100.49 لـ75.49 عدّى من غير ولا صف سجل.
--   2) مفيش INSERT على landing_orders خالص: 138 أوردر مالهمش أثر إنشاء.
--   3) landing_order_items مالوش trigger: تعديل كمية أو سعر سطر بعد الأوردر مابيسيبش أثر.

-- (أ) صفوف سطور الأوردر بتشاور على الأوردر نفسه، مش على السطر،
--     عشان «مين» في السجل = صاحب الأوردر (المسارات العامة actor_id فاضي بطبيعتها).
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

-- (ب) landing_orders: إنشاء + تعديل، والتعديل بيسجل الفلوس المحصّلة والتواريخ المالية كمان
drop trigger if exists audit_landing_orders on public.landing_orders;

create trigger audit_landing_orders_ins
  after insert on public.landing_orders
  for each row execute function public.audit_row_change();

create trigger audit_landing_orders_upd
  after update on public.landing_orders
  for each row
  when (
    old.status          is distinct from new.status
    or old.payment_status is distinct from new.payment_status
    or old.total          is distinct from new.total
    or old.unit_price     is distinct from new.unit_price
    or old.quantity       is distinct from new.quantity
    or old.discount       is distinct from new.discount
    or old.fee            is distinct from new.fee
    or old.shipping       is distinct from new.shipping
    or old.cod_collected  is distinct from new.cod_collected
    or old.paid_at        is distinct from new.paid_at
    or old.delivered_at   is distinct from new.delivered_at
    or old.cancelled_at   is distinct from new.cancelled_at
  )
  execute function public.audit_row_change();

-- (ج) سطور الأوردر
drop trigger if exists audit_landing_order_items on public.landing_order_items;
create trigger audit_landing_order_items
  after insert or update or delete on public.landing_order_items
  for each row execute function public.audit_row_change();
