-- أرشفة عميل: يختفي من القوايم، وأوردراته وفواتيره تفضل.
--
-- The customers screen is a view of the orders, so a customer is a phone number and has no row of its
-- own to delete — and deleting the orders to make a test customer disappear would erase the shop's
-- money record. So the customer is archived: one row here, keyed by the same (workspace, phone) pair the
-- screen groups by, and the screen leaves them out of the lists and the reports while every order, every
-- invoice and every number stays exactly where it was.
--
-- A separate table rather than a column on `store_customer_notes`: that table refuses an empty row (a
-- note with no text and no tags says nothing), and an archive is exactly a row with no note.
begin;

create table if not exists store_customer_archive (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  phone text not null,
  archived_at timestamptz not null default now(),
  archived_by uuid default auth.uid(),
  reason text,
  primary key (workspace_id, phone)
);

alter table store_customer_archive enable row level security;

drop policy if exists store_customer_archive_read on store_customer_archive;
create policy store_customer_archive_read on store_customer_archive for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists store_customer_archive_write on store_customer_archive;
create policy store_customer_archive_write on store_customer_archive for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists store_customer_archive_delete on store_customer_archive;
create policy store_customer_archive_delete on store_customer_archive for delete to authenticated
  using (is_workspace_editor(workspace_id));

commit;
