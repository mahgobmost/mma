-- rollback of 0243: table-wide SELECT back to authenticated
begin;
grant select on public.landing_orders to authenticated;
notify pgrst, 'reload schema';
commit;
