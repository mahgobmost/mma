-- The store's parity columns and the abandoned cart, in one migration.
--
-- Four things the shop needs that a row could not hold yet:
--   * a cart that lives on the server. A cart in the browser is invisible the moment the shopper
--     closes the tab, so nobody can tell her what she left behind. `token` is a random id the browser
--     keeps; `phone` fills in at checkout, which is the moment a cart becomes reachable;
--   * the option's own photo, code and weight, so a size can look different and a courier label can
--     say what the parcel weighs;
--   * which option an order bought, so the report can answer «أي مقاس بيتباع أكتر»;
--   * a product's own description and gallery, so a product page is written by the merchant and not
--     only by the page generator.
begin;

create table if not exists store_carts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  store_id uuid references landing_pages(id) on delete cascade,
  -- The browser's own id for this cart. Random, not guessable, and unique inside one workspace.
  token text not null,
  -- Null until checkout: a cart with no phone is a cart nobody can call back.
  phone text,
  lines jsonb not null default '[]'::jsonb,
  subtotal numeric(12, 2),
  last_seen_at timestamptz not null default now(),
  -- Set when an order came out of this cart, so a recovered cart is not counted as lost.
  recovered_order_id uuid references landing_orders(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists store_carts_token_idx on store_carts (workspace_id, token);
create index if not exists store_carts_recent_idx on store_carts (workspace_id, last_seen_at desc);

comment on table store_carts is 'سلال العملاء على السيرفر — التوكن من المتصفح، والرقم بيتسجل وقت الأوردر.';

alter table store_carts enable row level security;

-- The shop reads and updates its own carts.
drop policy if exists store_carts_member_read on store_carts;
create policy store_carts_member_read on store_carts for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists store_carts_member_write on store_carts;
create policy store_carts_member_write on store_carts for update to authenticated
  using (is_workspace_member(workspace_id))
  with check (is_workspace_member(workspace_id));

-- The shopper's browser writes its own cart before it has any identity, which is the only way a cart
-- can exist at all. The token is what it can reach: the API writes by (workspace_id, token), never by
-- listing rows, and no anonymous read policy exists — a shopper cannot browse other people's carts.
drop policy if exists store_carts_shopper_insert on store_carts;
create policy store_carts_shopper_insert on store_carts for insert to anon
  with check (true);

drop policy if exists store_carts_shopper_update on store_carts;
create policy store_carts_shopper_update on store_carts for update to anon
  using (true)
  with check (true);

-- The option's own picture, code and weight.
alter table store_variants add column if not exists image_url text;
alter table store_variants add column if not exists sku text;
alter table store_variants add column if not exists barcode text;
alter table store_variants add column if not exists weight_g integer check (weight_g is null or weight_g >= 0);

-- The order remembers the option it bought.
alter table landing_orders add column if not exists variant_id uuid references store_variants(id) on delete set null;
create index if not exists landing_orders_variant_idx on landing_orders (variant_id);

-- The product's own words and gallery.
alter table store_products add column if not exists description text;
alter table store_products add column if not exists images jsonb not null default '[]'::jsonb;

commit;
