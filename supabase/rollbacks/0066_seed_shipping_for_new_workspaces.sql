-- Undo 0066: no trigger, and the seeded rows are left alone. Removing rows a merchant may have priced
-- would delete her data to undo a default.
begin;
drop trigger if exists workspaces_seed_shipping on workspaces;
drop function if exists seed_shipping_rates();
commit;
