-- Variants and stock: the sizes, colours and counts a shop sells a product in.
--
-- One new table and nothing else. No existing table gains a column and no existing function changes
-- signature, so this migration lands on its own and a page that does not know about variants keeps
-- selling the product exactly as it does now. A product «has variants» when it has rows here, so no flag
-- on store_products is needed to say so.
--
-- The two rules the columns keep:
--   * `stock` null means «we do not count this», not zero. A merchant who never fills stock must keep
--     selling; writing 0 would silently close the shop for that item. Zero is a real number and means
--     sold out;
--   * a variant carries its own price. A size that costs more is the same product at a different price,
--     not a second product, so `price` is what the customer pays when the variant is chosen and the
--     product's own price is what is paid when no variant is chosen.
--
-- Who may touch it: the workspace's members read it, its editors write it. `anon` writes nothing — a
-- customer buying the last piece does not get to set the count; the server decrements it when an order
-- is written, and a count that ran out refuses the order instead of overselling.
begin;

create table if not exists store_variants (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  product_id uuid not null references store_products(id) on delete cascade,
  -- What the customer reads on the button: «أسود · M», «مقاس ٤٢», «عبوة ٢ كيلو».
  label text not null,
  -- What this variant costs. Null means it costs the product's own price, so a shop that only splits
  -- sizes types the size and nothing else.
  price numeric(12, 2) check (price is null or price >= 0),
  -- How many are left, or null for a shop that does not count. Never negative: the server refuses a
  -- line it cannot cover rather than writing a count below zero.
  stock integer check (stock is null or stock >= 0),
  position integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists store_variants_product_idx on store_variants (product_id, position);
create index if not exists store_variants_workspace_idx on store_variants (workspace_id);

alter table store_variants enable row level security;

drop policy if exists store_variants_read on store_variants;
create policy store_variants_read on store_variants for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists store_variants_insert on store_variants;
create policy store_variants_insert on store_variants for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists store_variants_update on store_variants;
create policy store_variants_update on store_variants for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

-- No delete policy: a variant that is no longer sold is switched off, so an order that named it keeps
-- pointing at something a person can read.

commit;
