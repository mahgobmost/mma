-- A cart order is a list of things, not a sentence.
--
-- The order row carried the whole bag as text in `bundle` and left `product_id`, `variant_id` and
-- `unit_price` null, because a row can only name one product. The stock trigger reads exactly those
-- three columns, so the only path customers actually use — add to cart, check out — took nothing off
-- the shelf and attributed no sale to any product. A real order (#62, two products) left the count at
-- 5 and 10 and wrote no `sale` movement at all.
--
-- The fix is one row per line, and the same take-the-stock function for both paths, so a sale is a
-- sale wherever it came from. Nothing is invented: a line with no product id takes no stock.
begin;

create table if not exists public.landing_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.landing_orders(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  product_id uuid references public.store_products(id) on delete set null,
  variant_id uuid references public.store_variants(id) on delete set null,
  name text,
  qty integer not null check (qty > 0),
  unit_price numeric(12, 2),
  created_at timestamptz not null default now()
);

create index if not exists landing_order_items_order_idx on public.landing_order_items (order_id);
create index if not exists landing_order_items_product_idx on public.landing_order_items (product_id);

alter table public.landing_order_items enable row level security;

-- The order is readable by the workspace's members; its lines follow the same rule.
drop policy if exists landing_order_items_read on public.landing_order_items;
create policy landing_order_items_read on public.landing_order_items for select to authenticated
  using (exists (
    select 1 from public.memberships m
    where m.user_id = auth.uid() and m.deleted_at is null
      and m.workspace_id = landing_order_items.workspace_id
  ));

grant select on public.landing_order_items to authenticated;
-- No insert/update/delete grant and no write policy: the lines are written by the server route with the
-- service key, which bypasses RLS. A browser that could write a line could take stock off a shelf by
-- hand, so the table is read-only for people and writable only by the server.

-- One place that takes stock off the shelf, whichever table asked. The oversold rule is the same one
-- the single-product order already followed: the count stops at zero and the movement says `oversold`,
-- because an order that was accepted is a number to fix, never a customer to turn away.
create or replace function public.stock_take(
  p_workspace uuid,
  p_product uuid,
  p_variant uuid,
  p_qty integer,
  p_ref uuid
) returns integer
language plpgsql security definer set search_path = public
as $$
declare v_old integer; v_want integer; v_applied integer;
begin
  -- The stock ledger's own trigger records an `adjustment` for every write it sees. The two functions
  -- that already move stock raise this flag before touching a count, so a sale is one movement and
  -- not two. Without this line the same sale is written twice: `sale -1` and `adjustment -1`.
  perform set_config('app.stock_ledger', 'on', true);

  v_want := -coalesce(p_qty, 1);

  if p_variant is not null then
    select stock into v_old from public.store_variants
     where id = p_variant and workspace_id = p_workspace for update;
    if not found or v_old is null then return 0; end if;

    if v_old + v_want < 0 then
      v_applied := -v_old;
      update public.store_variants set stock = 0 where id = p_variant;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (p_workspace, p_variant, v_applied, 'oversold', p_ref);
    else
      v_applied := v_want;
      update public.store_variants set stock = v_old + v_want where id = p_variant;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (p_workspace, p_variant, v_applied, 'sale', p_ref);
    end if;
    return v_applied;
  end if;

  if p_product is not null then
    select stock into v_old from public.store_products
     where id = p_product and workspace_id = p_workspace for update;
    if not found or v_old is null then return 0; end if;

    if v_old + v_want < 0 then
      v_applied := -v_old;
      update public.store_products set stock = 0 where id = p_product;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (p_workspace, p_product, v_applied, 'oversold', p_ref);
    else
      v_applied := v_want;
      update public.store_products set stock = v_old + v_want where id = p_product;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (p_workspace, p_product, v_applied, 'sale', p_ref);
    end if;
    return v_applied;
  end if;

  return 0;
end;
$$;

-- Who takes the stock, said once and in code: the order row takes it when it names a product (the
-- existing `order_stock_apply`), the lines take it when it does not. A path that wrote both would be
-- the only way to take it twice, and this guard makes that impossible rather than unlikely. The two
-- older functions are NOT redefined here: the database's copies carry the ledger flag, and rewriting
-- them from an older file would quietly drop it.
create or replace function public.order_item_stock_apply()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from public.landing_orders o where o.id = new.order_id and o.product_id is not null) then
    return new;
  end if;
  perform public.stock_take(new.workspace_id, new.product_id, new.variant_id, new.qty, new.order_id);
  return new;
end;
$$;

drop trigger if exists order_item_stock_apply_trg on public.landing_order_items;
create trigger order_item_stock_apply_trg after insert on public.landing_order_items
  for each row execute function public.order_item_stock_apply();

-- Cancelling or returning the order puts the lines back, exactly once.
create or replace function public.order_items_stock_reverse()
returns trigger language plpgsql security definer set search_path = public
as $$
declare item record; v_taken integer;
begin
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
$$;

drop trigger if exists order_items_stock_reverse_trg on public.landing_orders;
create trigger order_items_stock_reverse_trg after update of status on public.landing_orders
  for each row execute function public.order_items_stock_reverse();

revoke execute on function public.stock_take(uuid, uuid, uuid, integer, uuid) from public, anon, authenticated;
revoke execute on function public.order_item_stock_apply() from public, anon, authenticated;
revoke execute on function public.order_items_stock_reverse() from public, anon, authenticated;

-- What the table looked like when it was created, for the report.
do $$
declare v_items bigint;
begin
  select count(*) into v_items from public.landing_order_items;
  raise notice 'landing_order_items created, rows=%', v_items;
end $$;

commit;
