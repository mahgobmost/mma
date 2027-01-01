-- 0239 — the storefront's anonymous surface: a throttle, a retention step, a stricter lookup.
--
-- Four changes, all of them behaviour the app already assumes:
--   1. `cart_update` ignores a write that lands inside two seconds of the previous one. A cart does not need
--      more, and an anonymous endpoint without any throttle is an open loop. The IP limit belongs at the edge.
--   2. `cleanup_retention` gains a fifth step: carts untouched for seven days that never became an order.
--      Until now nothing ever deleted a cart, so the table could only grow.
--   3. `track_order` compares the whole normalised phone instead of its last nine digits: two customers who
--      share a nine-digit tail are different people, and one could read the other's order.
--   4. `anon` (and PUBLIC, which is where the grant really lives) loses EXECUTE on six trigger functions. They cannot be called directly (Postgres refuses
--      "trigger functions can only be called as triggers"), so this removes a privilege, not a capability.
--
-- Rollback: /downloads/0239_storefront_hardening_rollback.sql

begin;

-- 1) cart_update — the live body with a two-second floor between writes
CREATE OR REPLACE FUNCTION public.cart_update(p_token text, p_lines jsonb DEFAULT NULL::jsonb, p_subtotal numeric DEFAULT NULL::numeric, p_phone text DEFAULT NULL::text, p_workspace uuid DEFAULT NULL::uuid, p_store uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_workspace uuid;
  v_store uuid;
begin
  -- `p_subtotal` is kept in the signature and ignored: the browser's number is not money this shop agreed
  -- to, and the column that used to hold it is gone. Removing the parameter would change the signature and
  -- break every caller that still sends six arguments.
  if p_token is null or length(p_token) < 8 then
    raise exception 'invalid_token';
  end if;
  if p_workspace is null or p_store is null then
    raise exception 'cart_scope_required';
  end if;

  if not exists (select 1 from landing_pages where id = p_store and workspace_id = p_workspace) then
    raise exception 'cart_not_found';
  end if;

  select workspace_id, store_id into v_workspace, v_store
    from store_carts
   where token = p_token
     and workspace_id = p_workspace
   limit 1;
  if found and v_store is not null and v_store is distinct from p_store then
    raise exception 'cart_not_found';
  end if;

  insert into store_carts (workspace_id, store_id, token, lines, phone, last_seen_at)
  values (
    p_workspace,
    p_store,
    p_token,
    coalesce(p_lines, '[]'::jsonb),
    p_phone,
    now()
  )
  on conflict (workspace_id, token) do update
     set lines = coalesce(p_lines, store_carts.lines),
         phone = coalesce(p_phone, store_carts.phone),
         store_id = coalesce(store_carts.store_id, excluded.store_id),
         last_seen_at = now()
   -- 0239: a cart does not need more than one write every two seconds. Inside that window the write is
   -- ignored (the row stays as it was) rather than raising: the storefront keeps working, the row stops
   -- being rewritten by a loop. The IP limit lives at the edge, not here.
   where store_carts.last_seen_at < clock_timestamp() - interval '2 seconds';
end;
$function$;

-- 2) track_order — the live body with the full normalised phone
CREATE OR REPLACE FUNCTION public.track_order(p_slug text, p_number text, p_phone text)
 RETURNS TABLE(order_no bigint, status text, payment_status text, total numeric, created_at timestamp with time zone, bundle text, governorate text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_slug text := nullif(trim(coalesce(p_slug, '')), '');
  v_digits text := regexp_replace(coalesce(p_number, ''), '\D', '', 'g');
  v_hex text := lower(regexp_replace(coalesce(p_number, ''), '[^0-9a-zA-Z]', '', 'g'));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if v_slug is null or (v_digits = '' and v_hex = '') then return; end if;
  -- 0239: the whole normalised number is compared, not its last nine digits. Two customers who share a
  -- nine-digit tail are different people, and one of them was able to read the other's order.
  if length(public.normalized_phone(p_phone)) < 10 then return; end if;

  return query
  select o.order_no, o.status, o.payment_status, o.total::numeric, o.created_at, o.bundle, o.governorate
    from public.landing_orders o
    join public.landing_pages p on p.id = o.landing_id
   where p.body->>'slug' = v_slug
     and o.workspace_id = p.workspace_id
     and public.normalized_phone(o.phone) = public.normalized_phone(p_phone)
     and (
       (v_digits ~ '^[0-9]{1,9}$' and o.order_no = v_digits::bigint)
       or (length(v_hex) >= 8 and replace(o.id::text, '-', '') like v_hex || '%')
     )
   order by o.created_at desc
   limit 1;
end;
$function$;

-- 3) cleanup_retention — the live body with a fifth step
CREATE OR REPLACE FUNCTION public.cleanup_retention(p_dry_run boolean DEFAULT true)
 RETURNS TABLE(step_name text, rows_affected bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_n bigint;
begin
  -- 1) إشعارات أقدم من ٩٠ يوم
  if p_dry_run then
    select count(*) into v_n from public.notifications where created_at < now() - interval '90 days';
  else
    delete from public.notifications where created_at < now() - interval '90 days';
    get diagnostics v_n = row_count;
  end if;
  step_name := 'notifications_90d'; rows_affected := v_n; return next;

  -- 2) نداءات الرن أقدم من ٩٠ يوم
  if p_dry_run then
    select count(*) into v_n from public.stage_calls where created_at < now() - interval '90 days';
  else
    delete from public.stage_calls where created_at < now() - interval '90 days';
    get diagnostics v_n = row_count;
  end if;
  step_name := 'stage_calls_90d'; rows_affected := v_n; return next;

  -- 3) مخرجات المراحل: آخر ٢٠ لكل مشروع
  if p_dry_run then
    select count(*) into v_n from (
      select id, row_number() over (partition by project_id order by created_at desc) rn
      from public.stage_outputs
    ) x where rn > 50;
  else
    delete from public.stage_outputs s
     using (
       select id from (
         select id, row_number() over (partition by project_id order by created_at desc) rn
         from public.stage_outputs
       ) x where rn > 50
     ) d
     where s.id = d.id;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'stage_outputs_keep50_per_project'; rows_affected := v_n; return next;

  -- 4) نسخ الصفحات: آخر ٢٠ لكل صفحة
  if p_dry_run then
    select count(*) into v_n from (
      select id, row_number() over (partition by page_id order by written_at desc) rn
      from public.landing_page_versions
    ) x where rn > 50;
  else
    delete from public.landing_page_versions v
     using (
       select id from (
         select id, row_number() over (partition by page_id order by written_at desc) rn
         from public.landing_page_versions
       ) x where rn > 50
     ) d
     where v.id = d.id;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'landing_page_versions_keep50_per_page'; rows_affected := v_n; return next;

  -- 5) سلات ميتة: أقدم من ٧ أيام وما اتحولتش لأوردر
  -- A cart that converted to an order is a record of that order's origin; it is never deleted here.
  if p_dry_run then
    select count(*) into v_n from public.store_carts
     where last_seen_at < now() - interval '7 days' and recovered_order_id is null;
  else
    delete from public.store_carts
     where last_seen_at < now() - interval '7 days' and recovered_order_id is null;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'store_carts_7d_unconverted'; rows_affected := v_n; return next;

  -- audit_log مستثنى بالتصميم: سجل أمني مايتمسحش.
end
$function$;

-- 4) trigger functions do not belong to anon
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.record_landing_page_version() from public, anon, authenticated;
revoke execute on function public.seed_shipping_rates() from public, anon, authenticated;
revoke execute on function public.stale_later_stages() from public, anon, authenticated;
revoke execute on function public.stock_adjustment_ledger() from public, anon, authenticated;
revoke execute on function public.set_tenant_columns() from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
