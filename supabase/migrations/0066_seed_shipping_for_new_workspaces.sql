-- A new workspace starts with a complete shipping table, not an empty one.
--
-- 0062 seeded the 27 governorates for the workspaces that existed then. A workspace created after it —
-- which is every workspace a new merchant makes — started with no rates at all, so its orders stored
-- `shipping = null` and its settings screen opened on an empty table. The journey test found it: the
-- first real order of a brand-new account had no delivery row to read.
--
-- This seeds every new workspace at insert time, and backfills any workspace that has none. A zero
-- here is the merchant's stated price ("free"), which is what the storefront prints.
begin;

create or replace function seed_shipping_rates() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into shipping_rates (workspace_id, governorate, price)
  select new.id, g.name, 0
  from (values
  ('القاهرة'), ('الجيزة'), ('القليوبية'), ('الإسكندرية'), ('الدقهلية'), ('الشرقية'),
  ('الغربية'), ('المنوفية'), ('كفر الشيخ'), ('البحيرة'), ('دمياط'), ('بورسعيد'),
  ('الإسماعيلية'), ('السويس'), ('بني سويف'), ('الفيوم'), ('المنيا'), ('أسيوط'),
  ('سوهاج'), ('قنا'), ('الأقصر'), ('أسوان'), ('البحر الأحمر'), ('مطروح'),
  ('شمال سيناء'), ('جنوب سيناء'), ('الوادي الجديد')
  ) as g(name)
  on conflict (workspace_id, governorate) do nothing;
  return new;
end $$;

drop trigger if exists workspaces_seed_shipping on workspaces;
create trigger workspaces_seed_shipping
  after insert on workspaces
  for each row execute function seed_shipping_rates();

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
where not exists (select 1 from shipping_rates s where s.workspace_id = w.id)
on conflict (workspace_id, governorate) do nothing;

do $$
declare
  v_workspaces bigint;
  v_rows bigint;
  v_empty bigint;
begin
  select count(*) into v_workspaces from workspaces;
  select count(*) into v_rows from shipping_rates;
  select count(*) into v_empty from workspaces w
    where not exists (select 1 from shipping_rates s where s.workspace_id = w.id);
  raise notice 'shipping seed: workspaces=% rows=% empty_workspaces=%', v_workspaces, v_rows, v_empty;
end $$;

commit;
