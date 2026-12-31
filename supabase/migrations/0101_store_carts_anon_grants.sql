-- The guest cart needs a table privilege, not only a policy.
--
-- 0100 added the row policies that let an anonymous shopper write her own cart, but 0004 gave `anon`
-- SELECT on the schema and nothing else: a policy says which rows a role may touch, a grant says
-- whether the role may touch the table at all. Without this, every guest add-to-cart answered
-- «permission denied for table store_carts» — the cart never existed, so the abandoned-cart screen had
-- nothing to show and the shop lost the sale silently.
--
-- Insert and update only. No delete: a shopper's browser may correct its own cart, not erase rows.
-- Select stays as 0004 granted it, and no read policy exists for anon, so a token is still the only
-- way in — the grant widens what a role can attempt, the policy decides what it can see.
begin;

grant insert, update on table public.store_carts to anon;

-- The same hole, checked while we were here: the cart's own lines.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'store_cart_lines') then
    execute 'grant insert, update on table public.store_cart_lines to anon';
  end if;
end $$;

commit;
