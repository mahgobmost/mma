-- 0164_functions_from_live.sql
-- التسع دوال الشغّالة، منسوخة حرفيًا من pg_get_functiondef بتاريخ 2026-12-31 09:27 UTC.
-- الغرض: الريبو يطابق الداتابيز. الملف ده مش بيغيّر أي سلوك — هو نفس اللي شغّال أصلًا.
-- (create or replace بنفس الجسم = no-op)
begin;

-- accept_workspace_invite(uuid)
CREATE OR REPLACE FUNCTION public.accept_workspace_invite(p_token uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_invite workspace_invites;
  v_email text;
  v_org uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;

  select * into v_invite from workspace_invites where token = p_token for update;
  if v_invite.id is null then raise exception 'invite_not_found'; end if;
  if v_invite.status = 'accepted' then raise exception 'invite_already_used'; end if;
  if v_invite.status = 'revoked' then raise exception 'invite_revoked'; end if;
  if v_invite.expires_at < now() then raise exception 'invite_expired'; end if;

  select email into v_email from auth.users where id = auth.uid();
  if v_email is null or lower(v_email) <> lower(v_invite.email) then
    raise exception 'invite_email_mismatch';
  end if;

  select organization_id into v_org from workspaces where id = v_invite.workspace_id;
  if v_org is null then raise exception 'workspace_has_no_organization'; end if;

  insert into memberships (workspace_id, organization_id, user_id, role, created_by)
  values (v_invite.workspace_id, v_org, auth.uid(), v_invite.role, auth.uid())
  on conflict (workspace_id, user_id) do update
    set deleted_at = null,
        organization_id = excluded.organization_id,
        role = excluded.role,
        updated_at = now();

  update workspace_invites
  set status = 'accepted', accepted_by = auth.uid(), accepted_at = now()
  where id = v_invite.id;

  return v_invite.workspace_id;
end $function$;

-- notify_new_order(uuid,text,text,bigint,numeric)
CREATE OR REPLACE FUNCTION public.notify_new_order(p_ws uuid, p_title text, p_body text, p_order_no bigint DEFAULT NULL::bigint, p_total numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid;
  v_ok boolean;
  v_id uuid;
  v_order_no bigint;
  v_name text;
  v_gov text;
  v_total_db integer;
  v_total numeric;
  v_tot text;
  v_no text;
begin
  select organization_id,
         exists (select 1 from public.landing_pages p where p.workspace_id = p_ws and p.body->>'slug' is not null)
    into v_org, v_ok
    from public.workspaces where id = p_ws;

  if v_org is null or v_ok is not true then
    return null;
  end if;

  if p_order_no is not null then
    select o.order_no, o.name, o.governorate, o.total
      into v_order_no, v_name, v_gov, v_total_db
      from public.landing_orders o
     where o.workspace_id = p_ws and o.order_no = p_order_no
     limit 1;
  else
    -- المسار لسه بيبعت ٣ أرجامنت: نجيب أحدث أوردر في المساحة بدل ما ناخد نص من العميل
    select o.order_no, o.name, o.governorate, o.total
      into v_order_no, v_name, v_gov, v_total_db
      from public.landing_orders o
     where o.workspace_id = p_ws
       and o.created_at > now() - interval '30 minutes'
     order by o.created_at desc
     limit 1;
  end if;

  v_total := coalesce(v_total_db::numeric, p_total, 0);
  v_tot := case when v_total = round(v_total)
                then round(v_total)::text
                else to_char(round(v_total, 2), 'FM999999999990.00') end;
  v_no := v_order_no::text;

  insert into public.notifications (workspace_id, organization_id, project_id, user_id, channel, event, title, body, status)
  values (
    p_ws, v_org, null, null, 'in_app', 'new_order',
    left(format('أوردر جديد — %s · %s · %s ج',
                left(coalesce(nullif(btrim(v_name), ''), 'عميل'), 60),
                left(coalesce(nullif(btrim(v_gov), ''), 'محافظة مش مسجّلة'), 40),
                v_tot), 200),
    left(case when v_no is null
              then format('الإجمالي %s ج · الدفع عند الاستلام', v_tot)
              else format('أوردر %s · الإجمالي %s ج · الدفع عند الاستلام', v_no, v_tot) end, 500),
    'pending'
  )
  returning id into v_id;

  return v_id;
end;
$function$;

-- order_stock_apply()
CREATE OR REPLACE FUNCTION public.order_stock_apply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_old integer; v_want integer; v_applied integer;
begin
  perform set_config('app.stock_ledger', 'on', true);
  if new.variant_id is not null then
    select stock into v_old from public.store_variants
     where id = new.variant_id and workspace_id = new.workspace_id for update;
    if not found or v_old is null then return new; end if;

    v_want := -coalesce(new.quantity, 1);
    if v_old + v_want < 0 then
      v_applied := -v_old;
      update public.store_variants set stock = 0 where id = new.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.variant_id, v_applied, 'oversold', new.id);
    else
      v_applied := v_want;
      update public.store_variants set stock = v_old + v_want where id = new.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.variant_id, v_applied, 'sale', new.id);
    end if;
    return new;
  end if;

  if new.product_id is not null then
    select stock into v_old from public.store_products
     where id = new.product_id and workspace_id = new.workspace_id for update;
    if not found or v_old is null then return new; end if;

    v_want := -coalesce(new.quantity, 1);
    if v_old + v_want < 0 then
      v_applied := -v_old;
      update public.store_products set stock = 0 where id = new.product_id;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.product_id, v_applied, 'oversold', new.id);
    else
      v_applied := v_want;
      update public.store_products set stock = v_old + v_want where id = new.product_id;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.product_id, v_applied, 'sale', new.id);
    end if;
  end if;
  return new;
end;
$function$;

-- order_stock_reverse()
CREATE OR REPLACE FUNCTION public.order_stock_reverse()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_taken integer;
begin
  perform set_config('app.stock_ledger', 'on', true);
  if new.status not in ('cancelled', 'returned') then return new; end if;
  if old.status in ('cancelled', 'returned') then return new; end if;

  select coalesce(sum(delta), 0) into v_taken
    from public.stock_movements
   where ref_order_id = new.id and reason in ('sale', 'oversold');
  if v_taken >= 0 then return new; end if;

  if new.variant_id is not null then
    update public.store_variants set stock = coalesce(stock, 0) - v_taken where id = new.variant_id;
    insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
    values (new.workspace_id, new.variant_id, -v_taken, new.status, new.id);
  elsif new.product_id is not null then
    update public.store_products set stock = coalesce(stock, 0) - v_taken where id = new.product_id;
    insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
    values (new.workspace_id, new.product_id, -v_taken, new.status, new.id);
  end if;
  return new;
end;
$function$;

-- order_items_stock_reverse()
CREATE OR REPLACE FUNCTION public.order_items_stock_reverse()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare item record; v_taken integer;
begin
  -- تحديث الستوك جوه الدالة دي لازم يفتح علم الدفتر، وإلا تريجر الدفتر بيكتب حركة
  -- `adjustment` زيادة مع كل إرجاع — نفس الدرس اللي في stock_take.
  perform set_config('app.stock_ledger', 'on', true);
  if new.status not in ('cancelled', 'returned') then return new; end if;
  if old.status in ('cancelled', 'returned') then return new; end if;
  -- The order row's own reversal owns an order that names a product; the lines own the rest. Same rule
  -- as the take, so cancelling cannot put the count back twice.
  if new.product_id is not null then return new; end if;

  for item in select * from public.landing_order_items where order_id = new.id loop
    select coalesce(sum(delta), 0) into v_taken
      from public.stock_movements
     where ref_order_id = new.id
       and reason in ('sale', 'oversold')
       and coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(item.variant_id, '00000000-0000-0000-0000-000000000000'::uuid)
       and coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(item.product_id, '00000000-0000-0000-0000-000000000000'::uuid);
    if v_taken >= 0 then continue; end if;

    if item.variant_id is not null then
      update public.store_variants set stock = coalesce(stock, 0) - v_taken where id = item.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (new.workspace_id, item.variant_id, -v_taken, new.status, new.id);
    elsif item.product_id is not null then
      update public.store_products set stock = coalesce(stock, 0) - v_taken where id = item.product_id;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (new.workspace_id, item.product_id, -v_taken, new.status, new.id);
    end if;
  end loop;
  return new;
end;
$function$;

-- guard_run_transition()
CREATE OR REPLACE FUNCTION public.guard_run_transition()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'queued'          and new.status in ('running','canceled','failed')) or
      (old.status = 'running'         and new.status in ('paused_approval','paused_quota','done','failed','canceled','stalled')) or
      (old.status = 'paused_approval' and new.status in ('running','paused_quota','canceled','failed','stalled')) or
      (old.status = 'paused_quota'    and new.status in ('running','canceled','failed','stalled')) or
      (old.status = 'done'            and new.status in ('running','failed')) or
      (old.status = 'stalled'         and new.status in ('queued','running','canceled','failed')) or
      (old.status in ('failed','canceled') and new.status = 'queued')
    ) then
      raise exception 'invalid_run_transition:%->%', old.status, new.status;
    end if;
  end if;
  if new.status = 'running' and new.started_at is null then new.started_at := now(); end if;
  if new.status in ('done','failed','canceled','stalled') then new.finished_at := coalesce(new.finished_at, now()); end if;
  new.updated_at := now();
  return new;
end $function$;

-- store_shipping_rates(uuid)
CREATE OR REPLACE FUNCTION public.store_shipping_rates(p_ws uuid)
 RETURNS TABLE(governorate text, price numeric, is_free boolean)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r.governorate, r.price, r.is_free
    from public.shipping_rates r
   where r.workspace_id = p_ws
     and exists (
       select 1 from public.landing_pages p
        where p.workspace_id = p_ws
          and nullif(btrim(p.body->>'slug'), '') is not null
     )
$function$;

-- landing_orders_set_no()
CREATE OR REPLACE FUNCTION public.landing_orders_set_no()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.order_no is null and new.workspace_id is not null then
    new.order_no := public.next_order_no(new.workspace_id);
  end if;
  return new;
end;
$function$;

-- purchase_order_receive(uuid)
CREATE OR REPLACE FUNCTION public.purchase_order_receive(p_po uuid)
 RETURNS purchase_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  po purchase_orders;
  line record;
begin
  perform set_config('app.stock_ledger', 'on', true);
  select * into po from purchase_orders where id = p_po for update;
  if not found then raise exception 'purchase_order_not_found'; end if;
  if not is_workspace_editor(po.workspace_id) then raise exception 'not_allowed'; end if;
  if po.status = 'received' then raise exception 'already_received'; end if;
  if po.status = 'cancelled' then raise exception 'cancelled'; end if;

  -- ترتيب ثابت للأقفال: نفس ترتيب أي نداء تاني على نفس المنتجات
  for line in
    select * from purchase_order_items where purchase_order_id = p_po
     order by coalesce(variant_id, product_id)
  loop
    if line.variant_id is not null then
      update store_variants set stock = coalesce(stock, 0) + line.quantity, cost = line.unit_cost
       where id = line.variant_id;
      insert into stock_movements(workspace_id, variant_id, product_id, delta, reason)
      values (po.workspace_id, line.variant_id, line.product_id, line.quantity, 'restock');
    else
      if line.product_id is null then
        raise exception 'purchase_line_has_no_product';
      end if;
      update store_products set stock = coalesce(stock, 0) + line.quantity, cost = line.unit_cost
       where id = line.product_id;
      insert into stock_movements(workspace_id, product_id, delta, reason)
      values (po.workspace_id, line.product_id, line.quantity, 'restock');
    end if;
  end loop;

  update purchase_orders set status = 'received', received_at = now() where id = p_po
  returning * into po;
  return po;
end;
$function$;

commit;
