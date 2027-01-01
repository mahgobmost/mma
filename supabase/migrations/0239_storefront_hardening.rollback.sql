-- rollback of 0239: restore the three functions exactly as 0238 left them, and give PUBLIC/anon back
-- EXECUTE on the six trigger functions.
begin;
create or replace function public.cart_update(
  p_token text, p_lines jsonb default null, p_subtotal numeric default null,
  p_phone text default null, p_workspace uuid default null, p_store uuid default null)
returns void language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_workspace uuid; v_store uuid;
begin
  if p_token is null or length(p_token) < 8 then raise exception 'invalid_token'; end if;
  if p_workspace is null or p_store is null then raise exception 'cart_scope_required'; end if;
  if not exists (select 1 from landing_pages where id = p_store and workspace_id = p_workspace) then
    raise exception 'cart_not_found'; end if;
  select workspace_id, store_id into v_workspace, v_store from store_carts
   where token = p_token and workspace_id = p_workspace limit 1;
  if found and v_store is not null and v_store is distinct from p_store then raise exception 'cart_not_found'; end if;
  insert into store_carts (workspace_id, store_id, token, lines, phone, last_seen_at)
  values (p_workspace, p_store, p_token, coalesce(p_lines, '[]'::jsonb), p_phone, now())
  on conflict (workspace_id, token) do update
     set lines = coalesce(p_lines, store_carts.lines),
         phone = coalesce(p_phone, store_carts.phone),
         store_id = coalesce(store_carts.store_id, excluded.store_id),
         last_seen_at = now();
end;
$function$;

create or replace function public.track_order(p_slug text, p_number text, p_phone text)
returns table(order_no bigint, status text, payment_status text, total numeric, created_at timestamptz, bundle text, governorate text)
language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare
  v_slug text := nullif(trim(coalesce(p_slug, '')), '');
  v_digits text := regexp_replace(coalesce(p_number, ''), '\D', '', 'g');
  v_hex text := lower(regexp_replace(coalesce(p_number, ''), '[^0-9a-zA-Z]', '', 'g'));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if v_slug is null or (v_digits = '' and v_hex = '') then return; end if;
  if length(v_phone) < 9 then return; end if;
  return query
  select o.order_no, o.status, o.payment_status, o.total::numeric, o.created_at, o.bundle, o.governorate
    from public.landing_orders o
    join public.landing_pages p on p.id = o.landing_id
   where p.body->>'slug' = v_slug
     and o.workspace_id = p.workspace_id
     and right(regexp_replace(coalesce(o.phone, ''), '\D', '', 'g'), 9) = right(v_phone, 9)
     and ((v_digits ~ '^[0-9]{1,9}$' and o.order_no = v_digits::bigint)
          or (length(v_hex) >= 8 and replace(o.id::text, '-', '') like v_hex || '%'))
   order by o.created_at desc limit 1;
end;
$function$;

grant execute on function public.handle_new_user() to public, anon, authenticated;
grant execute on function public.record_landing_page_version() to public, anon, authenticated;
grant execute on function public.seed_shipping_rates() to public, anon, authenticated;
grant execute on function public.stale_later_stages() to public, anon, authenticated;
grant execute on function public.stock_adjustment_ledger() to public, anon, authenticated;
grant execute on function public.set_tenant_columns() to public, anon, authenticated;
-- cleanup_retention: the exact pre-0239 body, taken from the 0238 dump (four steps, no store_carts step).
create or replace function public.cleanup_retention(p_dry_run boolean DEFAULT true) RETURNS TABLE(step_name text, rows_affected bigint)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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

  -- audit_log مستثنى بالتصميم: سجل أمني مايتمسحش.
end
$$;

commit;
