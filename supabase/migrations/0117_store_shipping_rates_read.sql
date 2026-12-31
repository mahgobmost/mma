-- The shopfront reads the delivery prices as an anonymous visitor.
--
-- `shipping_rates` is written by the merchant's own screen and read by every shopper who opens a store,
-- and until now only a signed-in member could read it: the storefront fell back to a copy baked into the
-- page body at publish time, so a rate saved in settings never reached a shop nobody had republished —
-- Cairo answered «not shipped» while its row said 50.
--
-- The table stays closed to anonymous reads; the shop asks this one function, and it answers for a
-- workspace that actually has a published store. Prices are public on the shop anyway; nothing else on
-- the row is exposed.

create or replace function public.store_shipping_rates(p_ws uuid)
returns table (governorate text, price numeric)
language sql
security definer
set search_path to 'public'
as $$
  select r.governorate, r.price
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

-- An email row is a record of an attempt. It says «pending» until a provider accepted it, so a row that
-- says «sent» means something was actually sent.
alter table public.order_emails alter column status set default 'pending';

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.order_emails'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.order_emails drop constraint %I', c.conname);
  end loop;
  alter table public.order_emails
    add constraint order_emails_status_check check (status in ('pending', 'sent', 'failed'));
end $$;
