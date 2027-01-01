-- 0195 — a money column that is always null is a trap, not a placeholder.
--
-- `store_carts.subtotal` is `numeric(12,2)`, nullable, no default, with a `>= 0` check, and all thirteen rows
-- hold null. Nothing reads it: no view, no trigger, no index, no screen. The one thing that writes it is
-- `cart_update`, and it writes `null` on purpose (`app/api/store/cart/route.ts`: «رقم المتصفح مش فلوس المتجر
-- وافق عليها»). A column that is always null and still exists is a column the next person reads as «a total
-- this cart knows», and `if (cart.subtotal)` is one line away.
--
-- So the column goes, and the function stops writing it in the same transaction. The parameter stays:
-- dropping it would make a new signature, and every caller still passing six arguments would break.
--
-- Rollback: supabase/migrations/0195_drop_cart_subtotal.rollback.sql

begin;

-- The body the live database holds, with the two `subtotal` lines removed and nothing else changed.
create or replace function public.cart_update(
  p_token text,
  p_lines jsonb default null,
  p_subtotal numeric default null,
  p_phone text default null,
  p_workspace uuid default null,
  p_store uuid default null
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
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
         last_seen_at = now();
end;
$function$;

-- The check constraint goes with the column; this proves it, so a later reader does not have to guess.
alter table public.store_carts drop column if exists subtotal;

do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'store_carts' and column_name = 'subtotal'
  ) then
    raise exception 'store_carts.subtotal is still there';
  end if;
  if exists (select 1 from pg_constraint where conname = 'store_carts_subtotal_check') then
    raise exception 'store_carts_subtotal_check is still there';
  end if;
end $$;

commit;
