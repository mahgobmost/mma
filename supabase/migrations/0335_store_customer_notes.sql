-- 0335 — a merchant's own note and tags on a customer, without inventing a customers table.
--
-- The customers screen is a view of the orders: a phone number is the key the orders already share, and
-- opening a customer creates no record. This table is the one thing that has to be stored — what the
-- merchant knows about that phone («بيسأل كتير قبل ما يدفع», «عميل مهم») — and it is keyed the same way
-- the screen is: one row per shop per phone.
--
-- It is deliberately not a customers table: no name, no address, no order count. The orders stay the
-- truth about what was bought; this is only the merchant's own words beside them.
begin;

create table if not exists store_customer_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  -- The phone exactly as the orders carry it, normalised the way the screen normalises it before it
  -- asks (`lib/orders/blocklist.ts`). Text and not a foreign key: there is no row to point at.
  phone text not null,
  note text,
  tags text[] not null default '{}',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- An empty note with no tags says nothing and is not worth a row.
  constraint store_customer_notes_not_empty check (
    (note is not null and length(btrim(note)) > 0) or array_length(tags, 1) is not null
  )
);

-- One live row per shop per phone: a second save updates the first instead of adding a copy.
create unique index if not exists store_customer_notes_workspace_phone_idx
  on store_customer_notes (workspace_id, phone) where deleted_at is null;
create index if not exists store_customer_notes_tags_idx
  on store_customer_notes using gin (tags);

alter table store_customer_notes enable row level security;

drop policy if exists store_customer_notes_read on store_customer_notes;
create policy store_customer_notes_read on store_customer_notes for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists store_customer_notes_write on store_customer_notes;
create policy store_customer_notes_write on store_customer_notes for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists store_customer_notes_update on store_customer_notes;
create policy store_customer_notes_update on store_customer_notes for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

grant select, insert, update on store_customer_notes to authenticated;

comment on table store_customer_notes is
  'ملاحظة التاجر ووسومه على عميل (بالمفتاح: المساحة + الموبايل). الأوردرات هي الحقيقة، ده كلام التاجر جنبها.';

commit;
