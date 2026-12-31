-- «مفيش سعر» and «مجاني» are two different answers, and the table only had one number to say them with.
--
-- An empty box deletes the row (we do not deliver there). A merchant who wants free delivery to one
-- governorate had no way to say it that a zero could not also mean, so the shopfront read every stored
-- zero as free delivery — including the zeros a much older settings screen wrote for every governorate
-- it listed. This column carries the intention, and the shopfront keeps a zero only when it is set.

alter table public.shipping_rates
  add column if not exists is_free boolean not null default false;

-- `create or replace` cannot change a function's return type, so the old signature is dropped first.
drop function if exists public.store_shipping_rates(uuid);

create or replace function public.store_shipping_rates(p_ws uuid)
returns table (governorate text, price numeric, is_free boolean)
language sql
security definer
set search_path to 'public'
as $$
  select r.governorate, r.price, r.is_free
    from public.shipping_rates r
   where r.workspace_id = p_ws
     and exists (
       select 1 from public.landing_pages p
        where p.workspace_id = p_ws
          and p.body->>'slug' is not null
     )
$$;

revoke execute on function public.store_shipping_rates(uuid) from public;
grant execute on function public.store_shipping_rates(uuid) to anon, authenticated, service_role;
