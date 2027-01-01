-- 0240 — a cart can only be opened on a store that exists for the visitor.
--
-- `cart_update` is reachable by `anon`, and until now it accepted any `landing_pages` row of the workspace —
-- including a page with no slug and no store options, which the storefront cannot render at all.
--
-- Measured before writing this: 16 pages carry a slug, and all 16 have a `body.options` object, so this
-- refuses nothing that works today. It closes the door on pages that are not stores.
--
-- Rollback: /downloads/0240_cart_needs_published_store_rollback.sql

begin;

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

  -- 0240: a store the visitor cannot see is not a store they can fill a cart on. `/s/[slug]` renders from
  -- `body.options` + `body.sections` + `body.menu`, and `html` is only the `/l/[id]` path — so «published»
  -- here is a slug plus an options object, not an html string.
  if not exists (
    select 1 from landing_pages p
     where p.id = p_store
       and p.workspace_id = p_workspace
       and p.slug is not null
       and coalesce(jsonb_typeof(p.body->'options'), 'missing') = 'object'
  ) then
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

notify pgrst, 'reload schema';

commit;
