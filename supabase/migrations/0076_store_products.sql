-- The store's own products, so the editor can offer a real product instead of a name typed by hand.
--
-- Why a table and not a constant in the source: a price changes. A product list written into the code
-- goes stale in silence, and a landing page that shows yesterday's price is worse than a landing page
-- with no upsell at all. A row here can be re-read; a constant cannot.
--
-- Two rules the columns keep:
--   * a price the store does not state is null, never zero — an empty value means «not known», and a
--     page that prints 0 for it would be inventing a number;
--   * a product the store stops selling is `active = false`, not deleted, because a page that already
--     points at it must still be able to say what it was.
--
-- Who may touch it: the workspace's members read it, its editors write it. `anon` writes nothing —
-- this is the merchant's catalogue, not a public form.
begin;

create table if not exists store_products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  -- The store's own id for the product, when the store states one. Null is allowed: a product read
  -- from a page that states no id is still a real product, it just cannot be matched on a re-read.
  external_id text,
  name text not null,
  price numeric(12, 2),
  currency text,
  image_url text,
  product_url text not null,
  active boolean not null default true,
  -- When this row was last read from the store, so the screen can say how old the price is instead of
  -- presenting a snapshot as the live price.
  read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per product per workspace: a re-read updates the row instead of adding a second copy.
create unique index if not exists store_products_workspace_external_idx
  on store_products (workspace_id, external_id) where external_id is not null;
create index if not exists store_products_workspace_idx on store_products (workspace_id, active, name);

alter table store_products enable row level security;

drop policy if exists store_products_read on store_products;
create policy store_products_read on store_products for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists store_products_insert on store_products;
create policy store_products_insert on store_products for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists store_products_update on store_products;
create policy store_products_update on store_products for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

-- No delete policy on purpose: a product that stops selling is switched off, not removed.

commit;
