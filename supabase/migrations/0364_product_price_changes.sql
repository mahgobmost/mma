-- 0364 — سجل تغييرات سعر المنتج.
--
-- السعر رقم بيتغير من مكانين (فورم المنتج، واستيراد CSV)، ومحدش بيسأل «كان بكام قبل كده». التاجر
-- اللي بيعدّل 120 سعر بيلاقي نفسه مش عارف أنهي واحد غلط. سطر لكل تغيير حقيقي: القديم والجديد والوقت
-- ومين عمله ومن أنهي طريق.
create table if not exists product_price_changes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  product_id uuid not null references store_products(id) on delete cascade,
  old_price numeric(12, 2),
  new_price numeric(12, 2),
  old_sale_price numeric(12, 2),
  new_sale_price numeric(12, 2),
  currency text,
  -- من أنهي طريق: form · import · bulk. الطريق جزء من الحقيقة — «اتغير» لوحدها مش كفاية.
  source text not null default 'form',
  changed_by uuid,
  changed_at timestamptz not null default now()
);

comment on table product_price_changes is
  'سطر لكل تغيير سعر حقيقي: القديم والجديد والوقت وصاحبه والطريق. الصف اللي سعره مااتغيرش مايتكتبش.';

create index if not exists product_price_changes_product_idx
  on product_price_changes (product_id, changed_at desc);
create index if not exists product_price_changes_workspace_idx
  on product_price_changes (workspace_id, changed_at desc);

alter table product_price_changes enable row level security;

drop policy if exists product_price_changes_read on product_price_changes;
create policy product_price_changes_read on product_price_changes for select to authenticated
  using (is_workspace_member(workspace_id));

-- الكتابة للمحررين بس، وبنفس قاعدة الجداول: الشاشة مش حارس.
drop policy if exists product_price_changes_insert on product_price_changes;
create policy product_price_changes_insert on product_price_changes for insert to authenticated
  with check (is_workspace_editor(workspace_id));

-- مفيش سياسة تعديل ولا حذف: السجل تاريخ، والتاريخ مايتعدلش.
