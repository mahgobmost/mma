-- Rollback of 0195. The column comes back empty (every row held null), the constraint comes back as it was,
-- and `cart_update` writes it again exactly as the live database had it before this migration.
begin;

alter table public.store_carts add column if not exists subtotal numeric(12,2);

alter table public.store_carts drop constraint if exists store_carts_subtotal_check;
alter table public.store_carts
  add constraint store_carts_subtotal_check check (subtotal is null or subtotal >= 0);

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

commit;
