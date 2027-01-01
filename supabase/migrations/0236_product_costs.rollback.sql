-- rollback of 0236: the table is new and nothing else reads it; the cost columns still hold the values
begin;
drop table if exists public.product_costs;
commit;
