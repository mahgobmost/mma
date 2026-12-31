-- 0188 — the cart write checked the token's workspace and never the store's.
--
-- 0187 made `cart_update` an upsert scoped by `(workspace_id, token)`. It is `security definer`, so it
-- writes past RLS, and its only tenant check was «this token does not already belong to another
-- workspace». That leaves the pair itself unchecked: an anonymous call with workspace A and a store id
-- from workspace B was accepted and wrote a row. Anyone with the anon key could add carts to any merchant's
-- workspace under a store that is not theirs — a poisoned «السلال المتروكة» count, and a cart that comes
-- back on the wrong shop's page.
--
-- Two checks, in this order, before anything is written:
--   1. the store must belong to the workspace the call names;
--   2. the token, if it exists at all, must belong to this workspace — the same string in two workspaces is
--      two carts, and neither of them may block the other.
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
  if p_workspace is null or p_store is null then
    raise exception 'cart_scope_required';
  end if;

  -- A store is the workspace's, or the call is not this workspace's to serve. `security definer` means
  -- there is no policy behind this function to catch the mistake.
  if not exists (select 1 from landing_pages where id = p_store and workspace_id = p_workspace) then
    raise exception 'cart_not_found';
  end if;

  -- The token's owner, inside this workspace only: a token that exists in another workspace is a different
  -- cart, not a conflict, and it must not stop a legitimate first write here.
  select workspace_id, store_id into v_workspace, v_store
    from store_carts
   where token = p_token
     and workspace_id = p_workspace
   limit 1;
  if found and v_store is not null and v_store is distinct from p_store then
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
  'أول كتابة للسلة بتنشئ الصف واللي بعدها بتحدّثه — بعد التحقق إن المتجر بتاع المساحة، والتوكن مش متجر تاني.';

revoke all on function public.cart_update(text, jsonb, numeric, text, uuid, uuid) from public;
grant execute on function public.cart_update(text, jsonb, numeric, text, uuid, uuid) to anon, authenticated, service_role;
