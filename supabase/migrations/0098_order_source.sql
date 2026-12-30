-- Which store an order came from, written on the order itself.
--
-- `landing_id` already points at the page the order came from, so today the answer is one join away.
-- But a page can be edited, re-published or deleted, and the order has to keep saying where it came
-- from after that — a merchant reading last month's orders is asking about the shop as it was, not as
-- it is now. So the store's slug is copied onto the row at the moment the order is placed.
--
-- Not to be confused with `session_source`, which is the referrer host (where the visitor clicked
-- from). This column is the shop; that one is the road that led to it.
alter table landing_orders
  add column if not exists source text;

comment on column landing_orders.source is 'سلاج المتجر اللي الطلب اتعمل منه وقت الطلب. null = طلب أقدم من العمود ده، والمصدر بيتقرا من landing_id.';

create index if not exists landing_orders_source_idx on landing_orders (workspace_id, source);
