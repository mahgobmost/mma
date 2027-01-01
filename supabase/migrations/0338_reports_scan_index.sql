-- 0338 — the index the report exports actually read by.
--
-- The measurement on 100,000 orders: the CSV took 15.7 seconds for 20,000 rows and the same 15.7 for
-- 100,000. The cap was not the cost — the walk was. Every page of the report is
--
--   where workspace_id = $1 and created_at >= $2 and created_at < $3 order by created_at
--
-- and without this index the database answers it by reading the shop's orders and sorting them, for
-- every page of every export. One composite index answers the filter and the order together, so the
-- read starts at the window and stops at its end.
create index if not exists landing_orders_workspace_created_idx
  on landing_orders (workspace_id, created_at);

comment on index public.landing_orders_workspace_created_idx is
  'قراية التقارير والتصدير: المساحة + نافذة التاريخ، بنفس ترتيب القراية.';
