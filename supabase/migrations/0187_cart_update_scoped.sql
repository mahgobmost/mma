-- 0187 — the cart write the storefront actually calls, and the row it has never been able to create.
--
-- Two faults, one function:
--
-- 1. `POST /api/store/cart` calls `cart_update` with six arguments (token, lines, subtotal, phone,
--    workspace, store). The function the database had (0103) takes four. PostgREST matches a call by its
--    argument names, so every cart write answered «Could not find the function public.cart_update(...)».
-- 2. It was an `update`. No cart row has ever existed — every write has failed since the route was
--    written — so an update would have matched zero rows and refused with «cart_not_found»: the same 400
--    under a different sentence. A cart is written for the first time by a shopper who is not signed in,
--    and that first write has to create the row.
--
-- So this is an upsert, scoped: the workspace and the store are required arguments, and a token that
-- already belongs to another shop is refused rather than moved or duplicated.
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
-- `pg_temp` is named explicitly so a temp schema cannot shadow a table this function reads.
set search_path = public, pg_temp
as $function$
declare
  v_workspace uuid;
  v_store uuid;
begin
  if p_token is null or length(p_token) < 8 then
    raise exception 'invalid_token';
  end if;
  -- The shop and the workspace are not optional: a token on its own says nothing about which shop it
  -- belongs to, and a cart write that does not name both is the weaker call this migration replaces.
  if p_workspace is null or p_store is null then
    raise exception 'cart_scope_required';
  end if;

  -- A token that already exists somewhere else is not this shop's to write. Read first, refuse, and never
  -- move a row between shops: the unique key is (workspace_id, token) — `store_carts_token_idx` in 0100 —
  -- so the same string can exist in two workspaces, and only the one that owns it may be updated here.
  select workspace_id, store_id into v_workspace, v_store
    from store_carts
   where token = p_token
   limit 1;
  if found and (v_workspace is distinct from p_workspace or (v_store is not null and v_store is distinct from p_store)) then
    raise exception 'cart_not_found';
  end if;

  insert into store_carts (workspace_id, store_id, token, lines, subtotal, phone, last_seen_at)
  values (
    p_workspace,
    p_store,
    p_token,
    coalesce(p_lines, '[]'::jsonb),
    p_subtotal,
    p_phone,
    now()
  )
  on conflict (workspace_id, token) do update
     set lines = coalesce(p_lines, store_carts.lines),
         subtotal = coalesce(p_subtotal, store_carts.subtotal),
         phone = coalesce(p_phone, store_carts.phone),
         store_id = coalesce(store_carts.store_id, excluded.store_id),
         last_seen_at = now();
end;
$function$;

comment on function public.cart_update(text, jsonb, numeric, text, uuid, uuid) is
  'أول كتابة للسلة بتنشئ الصف، واللي بعدها بتحدّثه — مقيّدة بالمساحة والمتجر اللي الطلب جاي منهم.';

-- The same grants the four-argument version carries: a shopper writes her own cart without a session, and
-- nothing else. The old signature stays: nothing calls it, and dropping a function a deploy might still
-- name is how a rollback turns into a second outage.
revoke all on function public.cart_update(text, jsonb, numeric, text, uuid, uuid) from public;
grant execute on function public.cart_update(text, jsonb, numeric, text, uuid, uuid) to anon, authenticated, service_role;
