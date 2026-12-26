-- Shipping is the merchant's own price list, one row per governorate, and an order keeps what it was
-- charged. Until now every rate was hardcoded to zero in the renderer (the comment in
-- `lib/landing/render-options.ts` said so out loud), the order form already sent `notes` and
-- `shipping` in its body, and the route dropped both because the table had nowhere to put them.
--
-- What this does, in order:
--   1. creates `shipping_rates`: one row per workspace per governorate, with RLS scoped to membership
--      by the same predicate the order policies use (0061) — a member reads and writes only her own
--      workspace's rates;
--   2. seeds every existing workspace with the 27 governorates at zero, so the settings screen opens
--      on the full list. A zero here is the merchant's stated price ("free"), not an unknown one;
--   3. adds `notes` and `shipping` to `landing_orders`: the customer's note, and the delivery amount
--      that was added into `total`, kept beside it so an old order can still explain its own number.
--
-- No row is rewritten and no price is invented: existing orders keep `shipping` null and read as
-- "not recorded", which is the truth about them.
begin;

create table if not exists shipping_rates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  governorate text not null,
  price numeric(10,2) not null default 0 check (price >= 0),
  updated_at timestamptz not null default now(),
  unique (workspace_id, governorate)
);
create index if not exists shipping_rates_workspace_idx on shipping_rates (workspace_id);

alter table shipping_rates enable row level security;

drop policy if exists shipping_rates_read on shipping_rates;
create policy shipping_rates_read on shipping_rates for select to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = shipping_rates.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists shipping_rates_write on shipping_rates;
create policy shipping_rates_write on shipping_rates for all to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = shipping_rates.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  )
  with check (
    exists (
      select 1 from memberships m
      where m.workspace_id = shipping_rates.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

insert into shipping_rates (workspace_id, governorate, price)
select w.id, g.name, 0
from workspaces w
cross join (values
  ('القاهرة'), ('الجيزة'), ('القليوبية'), ('الإسكندرية'), ('الدقهلية'), ('الشرقية'),
  ('الغربية'), ('المنوفية'), ('كفر الشيخ'), ('البحيرة'), ('دمياط'), ('بورسعيد'),
  ('الإسماعيلية'), ('السويس'), ('بني سويف'), ('الفيوم'), ('المنيا'), ('أسيوط'),
  ('سوهاج'), ('قنا'), ('الأقصر'), ('أسوان'), ('البحر الأحمر'), ('مطروح'),
  ('شمال سيناء'), ('جنوب سيناء'), ('الوادي الجديد')
) as g(name)
on conflict (workspace_id, governorate) do nothing;

alter table landing_orders add column if not exists notes text;
alter table landing_orders add column if not exists shipping int;

do $$
declare
  v_rates bigint;
  v_workspaces bigint;
begin
  select count(*) into v_rates from shipping_rates;
  select count(*) into v_workspaces from workspaces;
  raise notice 'shipping_rates seeded: workspaces=% rows=% (expect rows = workspaces * 27)', v_workspaces, v_rates;
end $$;

commit;
