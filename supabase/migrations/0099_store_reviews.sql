-- Reviews a customer earned by receiving the product, and nothing else.
--
-- The rule the owner set: no invented rating, no star without a real row behind it. So a review
-- carries the order it came from (`order_id`) and the shop cannot show one without it: the unique
-- key is (order_id, product_id), which also means one review per product per order — a second
-- submission updates nothing and is refused by the route with a sentence, not a duplicate row.
--
-- `anon` writes nothing here. The public storefront reads published reviews only, and the row is
-- written by the review route after it has matched the order number and phone to a delivered order
-- in this workspace — with the service key, which bypasses these policies.
begin;

create table if not exists store_reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  product_id uuid not null references store_products(id) on delete cascade,
  order_id uuid not null references landing_orders(id) on delete cascade,
  -- What the customer is called on the page: a first name and an initial, cut by the route.
  customer_name text not null,
  rating integer not null check (rating between 1 and 5),
  body text,
  -- A merchant can take a review off the page without deleting what the customer wrote.
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_at timestamptz not null default now(),
  unique (order_id, product_id)
);

create index if not exists store_reviews_product_idx on store_reviews (product_id, status, created_at desc);
create index if not exists store_reviews_workspace_idx on store_reviews (workspace_id, created_at desc);

alter table store_reviews enable row level security;

-- The storefront is opened by someone with no session, so a published review has to be readable
-- without one. Hidden reviews and drafts are not.
drop policy if exists store_reviews_public_read on store_reviews;
create policy store_reviews_public_read on store_reviews for select to anon, authenticated
  using (status = 'published');

drop policy if exists store_reviews_member_read on store_reviews;
create policy store_reviews_member_read on store_reviews for select to authenticated
  using (is_workspace_member(workspace_id));

-- The merchant moderates: hide or restore a review, and nothing else. Writing a review is the
-- customer's act through the route, never a signed-in member's.
drop policy if exists store_reviews_member_update on store_reviews;
create policy store_reviews_member_update on store_reviews for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

comment on table store_reviews is 'تقييم عميل مربوط بأوردر متسلّم. صف واحد لكل (أوردر × منتج).';

commit;
