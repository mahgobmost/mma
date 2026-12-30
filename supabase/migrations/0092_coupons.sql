-- Coupons: a code a merchant hands out, and a record of every time one was used.
--
-- Two new tables and nothing else. No existing table gains a column and no existing function changes
-- signature, so this migration can land on its own and a page that does not know about coupons keeps
-- working exactly as it does now.
--
-- Two rules the columns keep:
--   * a limit that is not set is null, not zero. `max_uses = null` means «unlimited»; writing 0 there
--     would be a coupon that can never be used, which is the opposite of what an empty field means;
--   * a discount is `kind` + `value`, and `free_shipping` carries value 0. A code that pays for the
--     shipping is not a code that takes 0 off the order, and the two must not be confused when a
--     checkout adds up the total.
--
-- Who may touch it: the workspace's members read it, its editors write it. `anon` writes nothing —
-- redeeming a code happens on the server when an order is placed, not from a browser.
begin;

create table if not exists coupons (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  -- The code as the customer types it. Stored as typed, matched case-insensitively by the index below,
  -- so «EID10» and «eid10» are one coupon and not two.
  code text not null,
  kind text not null default 'percent' check (kind in ('percent', 'fixed', 'free_shipping')),
  -- A percentage (0-100) or an amount in the store's currency; zero for free shipping.
  value numeric(12, 2) not null default 0 check (value >= 0),
  -- The smallest order this code applies to. Zero means no minimum.
  min_total numeric(12, 2) not null default 0 check (min_total >= 0),
  -- How many times the code may be used in total, and by one phone number. Null is unlimited.
  max_uses integer check (max_uses is null or max_uses > 0),
  uses_count integer not null default 0 check (uses_count >= 0),
  per_customer integer check (per_customer is null or per_customer > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);

create unique index if not exists coupons_workspace_code_idx
  on coupons (workspace_id, upper(code));
create index if not exists coupons_workspace_active_idx on coupons (workspace_id, active, created_at desc);

-- One row per use. The order is the proof: a redemption without an order is a counter that was moved
-- by hand, and the merchant should be able to see the difference.
create table if not exists coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references coupons(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  order_id uuid references landing_orders(id) on delete set null,
  phone text,
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  created_at timestamptz not null default now()
);

create index if not exists coupon_redemptions_coupon_idx on coupon_redemptions (coupon_id, created_at desc);
create index if not exists coupon_redemptions_workspace_idx on coupon_redemptions (workspace_id, created_at desc);
create index if not exists coupon_redemptions_phone_idx on coupon_redemptions (coupon_id, phone);

alter table coupons enable row level security;

drop policy if exists coupons_read on coupons;
create policy coupons_read on coupons for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists coupons_insert on coupons;
create policy coupons_insert on coupons for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists coupons_update on coupons;
create policy coupons_update on coupons for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

-- No delete policy on purpose: a code that stops working is switched off, so its redemptions keep
-- pointing at something a person can read.

alter table coupon_redemptions enable row level security;

drop policy if exists coupon_redemptions_read on coupon_redemptions;
create policy coupon_redemptions_read on coupon_redemptions for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists coupon_redemptions_insert on coupon_redemptions;
create policy coupon_redemptions_insert on coupon_redemptions for insert to authenticated
  with check (is_workspace_editor(workspace_id));

commit;
