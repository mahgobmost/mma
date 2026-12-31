-- 0186 — which door an order came through.
--
-- `landing_orders.source` already carries the shop's slug, which answers «which shop» and not «which
-- channel». A report asking where the orders come from reads that column and gets a slug back, so
-- «مين جاي من ستور ومين من لاندنج ومين اتكتب بإيد» has no answer today. This is that answer, in its own
-- column, with three values and nothing else: the storefront, a landing page, and a person.
--
-- The column is nullable on purpose. Orders placed before this migration cannot be sorted: a store order
-- and a landing order both carry `landing_id` and both carry the same slug in `source`, so a backfill
-- would be a guess written into rows nobody can correct later. One case is provable — an order with no
-- page behind it was typed by a person — and that is the only backfill here.
alter table public.landing_orders
  add column if not exists channel text;

alter table public.landing_orders
  drop constraint if exists landing_orders_channel_check;

alter table public.landing_orders
  add constraint landing_orders_channel_check
  check (channel is null or channel in ('store', 'landing', 'manual'));

-- The one historical case that can be proven: no page, so no storefront made it.
update public.landing_orders
  set channel = 'manual'
  where channel is null
    and landing_id is null;

comment on column public.landing_orders.channel is
  'Which door the order came through: store (the storefront), landing (a landing page), manual (typed by a person). Null on orders placed before 0186 that cannot be sorted.';

create index if not exists landing_orders_channel_idx
  on public.landing_orders (workspace_id, channel, created_at desc);
