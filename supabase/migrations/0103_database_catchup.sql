-- =====================================================================
-- Brandmind (MMA) — DDL catch-up
-- كل اللي اتطبّق على قاعدة الإنتاج من غير ملف ميجريشن في الريبو.
-- اتولّد من القاعدة نفسها (pg_get_functiondef + information_schema).
-- الترتيب مهم. الملف آمن لإعادة التشغيل (idempotent) على قاعدة فيها الكائنات دي.
-- =====================================================================

-- ---------- 0) عمود الأرشفة ----------
alter table public.landing_orders add column if not exists archived_at timestamptz;

-- ---------- 1) ربط الأوردر بصفحة اللاندنج (للسياسة) ----------
create or replace function public.landing_page_belongs(p_page uuid, p_ws uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.landing_pages lp where lp.id = p_page and lp.workspace_id = p_ws);
$$;
revoke execute on function public.landing_page_belongs(uuid,uuid) from public;
grant execute on function public.landing_page_belongs(uuid,uuid) to anon, authenticated, service_role;

-- ---------- 2) عداد ترقيم الأوردرات ----------
create table if not exists public.order_counters (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  next_no bigint not null default 1
);
alter table public.order_counters enable row level security;
-- مفيش سياسات: الوصول عن طريق الدالة بس
CREATE OR REPLACE FUNCTION public.cart_update(p_token text, p_lines jsonb DEFAULT NULL::jsonb, p_subtotal numeric DEFAULT NULL::numeric, p_phone text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_token is null or length(p_token) < 8 then
    raise exception 'invalid_token';
  end if;
  update public.store_carts
     set lines = coalesce(p_lines, lines),
         subtotal = coalesce(p_subtotal, subtotal),
         phone = coalesce(p_phone, phone),
         last_seen_at = now()
   where token = p_token;
  if not found then
    raise exception 'cart_not_found';
  end if;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.is_platform_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.org_members m
    where m.user_id = auth.uid()
      and m.deleted_at is null
      and m.role_key in ('platform_admin', 'super_admin')
  );
$function$
;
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
$function$
;
CREATE OR REPLACE FUNCTION public.next_order_no(p_ws uuid)
 RETURNS bigint
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.order_counters (workspace_id, next_no) values (p_ws, 1)
  on conflict (workspace_id) do update set next_no = public.order_counters.next_no + 1
  returning next_no;
$function$
;
CREATE OR REPLACE FUNCTION public.order_stock_apply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_old integer; v_want integer; v_applied integer;
begin
  if new.variant_id is null then return new; end if;
  -- مخزون null = غير متتبَّع: يبيع عادي، مفيش خصم ومفيش حركة
  select stock into v_old
    from public.store_variants
   where id = new.variant_id and workspace_id = new.workspace_id
   for update;
  if not found then return new; end if;
  if v_old is null then return new; end if;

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
    values (new.workspace_id, new.variant_id, v_applied, 'order', new.id);
  end if;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.order_stock_reverse()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_taken integer;
begin
  if new.variant_id is null then return new; end if;
  if new.status not in ('cancelled', 'returned') then return new; end if;
  if old.status in ('cancelled', 'returned') then return new; end if;

  select coalesce(sum(delta), 0) into v_taken
    from public.stock_movements
   where ref_order_id = new.id and reason in ('order', 'oversold');

  if v_taken < 0 then
    update public.store_variants
       set stock = coalesce(stock, 0) - v_taken
     where id = new.variant_id;
    insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
    values (new.workspace_id, new.variant_id, -v_taken, new.status, new.id);
  end if;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.store_carts_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'cart_workspace_immutable';
  end if;
  if new.store_id is distinct from old.store_id then
    raise exception 'cart_store_immutable';
  end if;
  if new.recovered_order_id is distinct from old.recovered_order_id and new.recovered_order_id is not null then
    raise exception 'cart_recovery_not_allowed';
  end if;
  return new;
end $function$
;

-- ---------- 3) المخزون ----------
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  variant_id uuid not null references public.store_variants(id) on delete cascade,
  delta integer not null,
  reason text not null,
  ref_order_id uuid references public.landing_orders(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists stock_movements_ws_idx on public.stock_movements(workspace_id, created_at desc);
create index if not exists stock_movements_order_idx on public.stock_movements(ref_order_id);
alter table public.stock_movements enable row level security;
drop policy if exists stock_movements_read on public.stock_movements;
create policy stock_movements_read on public.stock_movements
  for select to authenticated using (public.is_workspace_member(workspace_id));
revoke insert, update, delete on public.stock_movements from anon, authenticated;

-- ---------- 4) الـtriggers ----------
drop trigger if exists order_stock_apply_trg on public.landing_orders;
create trigger order_stock_apply_trg after insert on public.landing_orders
  for each row execute function public.order_stock_apply();

drop trigger if exists order_stock_reverse_trg on public.landing_orders;
create trigger order_stock_reverse_trg after update of status on public.landing_orders
  for each row execute function public.order_stock_reverse();

drop trigger if exists store_carts_guard_trg on public.store_carts;
create trigger store_carts_guard_trg before update on public.store_carts
  for each row execute function public.store_carts_guard();

-- ---------- 5) الصلاحيات على الدوال ----------
revoke execute on function public.next_order_no(uuid) from public, anon, authenticated;
revoke execute on function public.order_stock_apply() from public, anon, authenticated;
revoke execute on function public.order_stock_reverse() from public, anon, authenticated;
revoke execute on function public.store_carts_guard() from public, anon, authenticated;
revoke execute on function public.is_platform_admin() from public, anon;
revoke execute on function public.cart_update(text,jsonb,numeric,text) from public;
grant execute on function public.cart_update(text,jsonb,numeric,text) to anon, authenticated;
revoke execute on function public.sales_report(uuid,timestamptz,timestamptz) from public, anon;
grant execute on function public.sales_report(uuid,timestamptz,timestamptz) to authenticated, service_role;

-- ---------- 6) سياسات RLS ----------
drop policy if exists landing_orders_insert on public.landing_orders;
drop policy if exists landing_orders_public_insert on public.landing_orders;
create policy landing_orders_public_insert on public.landing_orders
  for insert to anon, authenticated
  with check (
    public.landing_page_belongs(landing_id, workspace_id)
    and status in ('new', 'pending')
    and payment_status = 'unpaid'
    and coalesce(total, 0) >= 0
    and coalesce(unit_price, 0) >= 0
    and coalesce(quantity, 1) > 0
    and coalesce(cod_collected, 0) = 0
    and coalesce(ship_attempts, 0) = 0
    and confirmed_at is null and shipped_at is null and delivered_at is null
    and returned_at is null and cancelled_at is null and viewed_at is null
    and spam_at is null and waybill_no is null and courier is null
  );

drop policy if exists hook_templates_all on public.hook_templates;
drop policy if exists hook_templates_read on public.hook_templates;
create policy hook_templates_read on public.hook_templates for select to authenticated
  using (exists (select 1 from public.memberships m where m.user_id = auth.uid() and m.deleted_at is null));
drop policy if exists hook_templates_admin_write on public.hook_templates;
create policy hook_templates_admin_write on public.hook_templates for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists vocab_values_all on public.vocab_values;
drop policy if exists vocab_values_read on public.vocab_values;
create policy vocab_values_read on public.vocab_values for select to authenticated
  using (exists (select 1 from public.memberships m where m.user_id = auth.uid() and m.deleted_at is null));
drop policy if exists vocab_values_admin_write on public.vocab_values;
create policy vocab_values_admin_write on public.vocab_values for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists telegram_bindings_read on public.telegram_bindings;
drop policy if exists telegram_bindings_owner_read on public.telegram_bindings;
create policy telegram_bindings_owner_read on public.telegram_bindings for select to authenticated
  using (public.is_workspace_owner(workspace_id));

drop policy if exists audit_read_admin on public.audit_log;
create policy audit_read_admin on public.audit_log for select to authenticated
  using (public.is_workspace_owner(workspace_id) or public.is_platform_admin());

-- السلة: grant + سياسات الزائر
grant insert, update on public.store_carts to anon;
drop policy if exists store_carts_shopper_insert on public.store_carts;
create policy store_carts_shopper_insert on public.store_carts for insert to anon
  with check (workspace_id is not null and store_id is not null);
drop policy if exists store_carts_shopper_update on public.store_carts;
create policy store_carts_shopper_update on public.store_carts for update to anon
  using (true) with check (true);

-- ---------- 7) sales_report (النسخة النهائية: يوم القاهرة + كل المحافظات + استثناء المؤرشف) ----------
CREATE OR REPLACE FUNCTION public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if p_from is null or p_to is null or p_from >= p_to then
    raise exception 'invalid_period';
  end if;
  return (
    with scoped as (
      select o.id, o.status, o.total, o.governorate, o.created_at
      from public.landing_orders o
      where o.workspace_id = p_workspace
        and o.created_at >= p_from
        and o.created_at < p_to
        and o.archived_at is null
    ),
    paid as (select * from scoped where status <> 'cancelled')
    select jsonb_build_object(
      'orders', (select count(*) from scoped),
      'cancelled', (select count(*) from scoped where status = 'cancelled'),
      'withTotal', (select count(*) from paid where total is not null),
      'revenue', (select coalesce(sum(total), 0) from paid where total is not null),
      'average', (select case when count(*) = 0 then null else round(avg(total)) end from paid where total is not null),
      'byDay', coalesce((
        select jsonb_agg(jsonb_build_object('day', day, 'orders', orders, 'revenue', revenue) order by day)
        from (select (created_at at time zone 'Africa/Cairo')::date as day, count(*) as orders,
                     coalesce(sum(total), 0) as revenue
              from paid group by 1) d), '[]'::jsonb),
      'byGovernorate', coalesce((
        select jsonb_agg(jsonb_build_object('governorate', governorate, 'orders', orders, 'revenue', revenue)
                         order by revenue desc, governorate)
        from (select coalesce(nullif(trim(governorate), ''), 'مش مسجّل') as governorate,
                     count(*) as orders, coalesce(sum(total), 0) as revenue
              from paid group by 1) g), '[]'::jsonb),
      'byStatus', coalesce((
        select jsonb_agg(jsonb_build_object('status', status, 'orders', orders) order by orders desc)
        from (select status, count(*) as orders from scoped group by 1) s), '[]'::jsonb)
    )
  );
end;
$function$
;

-- ---------- 8) تعليقات ----------
comment on function public.sales_report(uuid,timestamptz,timestamptz) is 'تقرير بيع لمتجر واحد في فترة: عدد الأوردرات، الملغي، الإيراد، المتوسط، يوم بيوم (بتوقيت القاهرة) ومحافظة بمحافظة. الأوردر المؤرشف مستثنى.';
