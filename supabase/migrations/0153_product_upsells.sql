-- المنتجات المرتبطة: «اللي بيشتري ده، بياخد ده كمان» — باختيار التاجر، مش بتوصية آلية.
--
-- الصف معناه «اعرض المنتج B مع المنتج A»، و`place` بتقول فين: على صفحة المنتج، ولا في السلة، ولا في الاتنين
-- (صفين). الاختيار يدوي بالقصد: التوصية الآلية اللي بتغلط مرة واحدة بتخلي التاجر يقفلها للأبد.
--
-- قاعدتين:
--   * منتج مايتوصّش بنفسه — `check (product_id <> upsell_id)`؛
--   * الصف الفريد (منتج، مرتبط، مكان) معناه إن الحفظ تكرار مش بيضاعف الكارت مرتين.
begin;

create table if not exists store_upsells (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  product_id uuid not null references store_products(id) on delete cascade,
  upsell_id uuid not null references store_products(id) on delete cascade,
  -- المكان اللي الكارت بيظهر فيه. السلة صفحة تانية، فالصف بيتكرر لكل مكان.
  place text not null default 'product' check (place in ('product', 'cart')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  check (product_id <> upsell_id)
);

create unique index if not exists store_upsells_unique_idx on store_upsells (product_id, upsell_id, place);
create index if not exists store_upsells_product_idx on store_upsells (workspace_id, product_id, place, position);

alter table store_upsells enable row level security;

drop policy if exists store_upsells_read on store_upsells;
create policy store_upsells_read on store_upsells for select to authenticated
  using (is_workspace_member(workspace_id));

-- الزائر بيقرا الربط عشان يشوف الكارت على صفحة المنتج. الربط نفسه مش سر: هو منتجين في نفس المتجر.
drop policy if exists store_upsells_public_read on store_upsells;
create policy store_upsells_public_read on store_upsells for select to anon
  using (true);

drop policy if exists store_upsells_insert on store_upsells;
create policy store_upsells_insert on store_upsells for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists store_upsells_delete on store_upsells;
create policy store_upsells_delete on store_upsells for delete to authenticated
  using (is_workspace_editor(workspace_id));

grant select, insert, delete on store_upsells to authenticated;
grant select on store_upsells to anon;

commit;
