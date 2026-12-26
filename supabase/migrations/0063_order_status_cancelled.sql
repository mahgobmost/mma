-- One spelling for one state. The lifecycle table (`lib/cod/lifecycle.ts`) settled on `cancelled`;
-- rows written before it, and the desk's own buttons, used `canceled`. Two spellings of one state is
-- a funnel that reports half its cancellations.
--
-- This rewrites the rows and prints the count it rewrote, so the number comes from the run.
begin;

do $$
declare
  v_before bigint;
  v_after bigint;
begin
  select count(*) into v_before from landing_orders where status = 'canceled';
  update landing_orders set status = 'cancelled' where status = 'canceled';
  select count(*) into v_after from landing_orders where status = 'canceled';
  raise notice 'order status spelling: canceled_rows_rewritten=% canceled_rows_left=%', v_before, v_after;
end $$;

commit;
