-- Did this customer agree to hear from the shop?
--
-- The order form is where a shop earns the right to message someone, and the answer is the customer's:
-- a box they tick, or a box they leave alone. Recording it on the order is not enough — an order is a
-- purchase, not a permission — so the answer gets its own row, with the moment it was given and the
-- page it was given on.
--
-- Written by the order routes at the moment the order is placed (not by the place function: consent is
-- the app's question, and the function's job is the money). Read by whatever sends a message later; a
-- number with no row here has not agreed to anything.

create table if not exists customer_consent (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  order_id uuid references landing_orders(id) on delete set null,
  phone text not null,
  marketing_opt_in boolean not null default false,
  source text not null default 'store',
  created_at timestamptz not null default now()
);

create index if not exists customer_consent_phone_idx on customer_consent (workspace_id, phone, created_at desc);

alter table customer_consent enable row level security;

-- The row is written by the order route with the SERVICE key, exactly like the order itself
-- (landing_orders has no anon INSERT grant either). No anon insert policy and no anon grant: an
-- insert policy whose only check is `workspace_id is not null` would let anyone on the internet
-- write a consent row into any workspace. Consent is a legal record — writes come from the route.
-- Reading is the shop's, and only the shop's.

drop policy if exists customer_consent_read on customer_consent;
create policy customer_consent_read on customer_consent for select to authenticated
  using (is_workspace_member(workspace_id));

-- A consent that can be edited after the fact is not a record of what the customer said.
create or replace function forbid_consent_mutation() returns trigger language plpgsql as $$
begin raise exception 'customer_consent is append-only'; end $$;

drop trigger if exists consent_no_update on customer_consent;
create trigger consent_no_update before update or delete on customer_consent
  for each row execute function forbid_consent_mutation();

