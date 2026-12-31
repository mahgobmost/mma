-- 0174_order_items_unit_price_and_tenant.sql
-- B2-1: `landing_order_items.unit_price` مفيش عليه أي CHECK — كان بيقبل -50.
--       الصفوف الحالية: 2 · سالب 0 · NULL 0 → الـCHECK هيتحقق على طول.
-- B2-2: بند أوردر كان ينفع يتحفظ بـworkspace_id مختلف عن الأوردر بتاعه.
alter table public.landing_order_items
  add constraint landing_order_items_unit_price_nonneg check (unit_price >= 0);

create or replace function public.guard_order_item_tenant()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_ws uuid;
begin
  if new.order_id is null then
    return new;  -- مسموح: العمود NOT NULL أصلاً، بس منكسرش لو اتغيّر
  end if;

  select o.workspace_id into v_ws from public.landing_orders o where o.id = new.order_id;

  if v_ws is null then
    return new;  -- الأوردر مش موجود: الـFK هيمسكه
  end if;

  if new.workspace_id is distinct from v_ws then
    raise exception 'order_item_workspace_mismatch: البند لازم يكون في مساحة الأوردر (%)', v_ws
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_order_item_tenant on public.landing_order_items;
create trigger guard_order_item_tenant
  before insert or update on public.landing_order_items
  for each row execute function public.guard_order_item_tenant();
