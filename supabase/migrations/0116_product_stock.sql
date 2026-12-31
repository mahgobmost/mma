-- 0116: المخزون بيشتغل على المنتج نفسه لما مفيش variant
begin;

alter table public.landing_orders  add column if not exists product_id uuid references public.store_products(id) on delete set null;
alter table public.stock_movements add column if not exists product_id uuid references public.store_products(id) on delete cascade;

create or replace function public.product_belongs(p_product uuid, p_ws uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.store_products p where p.id = p_product and p.workspace_id = p_ws);
$$;
revoke execute on function public.product_belongs(uuid,uuid) from public;
grant execute on function public.product_belongs(uuid,uuid) to anon, authenticated, service_role;

drop policy if exists landing_orders_public_insert on public.landing_orders;
create policy landing_orders_public_insert on public.landing_orders
  for insert to anon, authenticated
  with check (
    public.landing_page_belongs(landing_id, workspace_id)
    and (product_id is null or public.product_belongs(product_id, workspace_id))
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

create or replace function public.order_stock_apply()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_old integer; v_want integer; v_applied integer;
begin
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
$$;

create or replace function public.order_stock_reverse()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_taken integer;
begin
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
$$;

revoke execute on function public.order_stock_apply() from public, anon, authenticated;
revoke execute on function public.order_stock_reverse() from public, anon, authenticated;

commit;
