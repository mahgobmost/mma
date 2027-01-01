-- 0251: المرتجعات — مبلغ موجب، مرتجع نشط واحد، وممنوع مرتجع على أوردر لسه جديد
-- قرارات صاحب المنتج (١ يناير ٠١:٤٧):
--   ١) المرتجع اللي مبلغه NULL: يتحول من refunded لـ received، من غير تخمين مبلغ.
--   ٢) المكرر على أوردر 5eed0cfc: يتشال الأحدث 8a323601 والأقدم 22455128 يفضل.
--   ٣) CHECK حقيقي بدل الـtrigger المؤجل: refunded يستلزم مبلغ > 0.
--   ٤) unique جزئي: مرتجع نشط واحد لكل أوردر.
--   ٥) حارس: ممنوع مرتجع received/refunded على أوردر حالته لسه new.

begin;

-- ٠) شيل الـtrigger المؤجل الأول — ALTER TABLE بيفشل لو فيه trigger events معلّقة
drop trigger if exists store_returns_refund_needs_amount on public.store_returns;

-- ١) المرتجعين بمبلغ فاضي
update public.store_returns
   set status = 'received'
 where status = 'refunded'
   and amount is null;

-- ٢) المكرر (بنوده الأول، وهو متطابق حرفيًا مع الأقدم)
delete from public.store_return_items
 where return_id = '8a323601-c8dd-446c-84a3-d603a0424287';

delete from public.store_returns
 where id = '8a323601-c8dd-446c-84a3-d603a0424287';

-- ٣) CHECK حقيقي بدل الـtrigger المؤجل (الـdrop قبل التعديلات، وإلا يبقى فيه trigger events معلّقة)
alter table public.store_returns
  add constraint store_returns_refunded_needs_amount
  check (status <> 'refunded' or (amount is not null and amount > 0)) not valid;

alter table public.store_returns
  validate constraint store_returns_refunded_needs_amount;

-- ٤) مرتجع نشط واحد لكل أوردر (الملغي مش داخل في الحساب)
create unique index if not exists store_returns_one_active
  on public.store_returns (order_id)
  where status in ('requested','approved','received','refunded');

-- ٥) ممنوع مرتجع مستلم/مردود على أوردر لسه new
create or replace function public.guard_return_needs_real_order()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  -- بنفحص لحظة الدخول على الحالة بس، مش أي تحديث تاني على الصف
  if tg_op = 'UPDATE'
     and old.status in ('received', 'refunded')
     and new.status in ('received', 'refunded') then
    return new;
  end if;

  if new.status in ('received', 'refunded')
     and exists (select 1 from public.landing_orders o
                  where o.id = new.order_id and o.status = 'new') then
    raise exception 'return_on_new_order'
      using errcode = '23514',
        hint = 'الأوردر لسه جديد — مينفعش يتسجل عليه مرتجع مستلم أو مردود قبل ما يتحوّل لـمؤكد/متسلّم.';
  end if;

  -- BEFORE trigger: لازم NEW، مش NULL — NULL بيلغي العملية بصمت
  return new;
end
$function$;

drop trigger if exists guard_return_needs_real_order on public.store_returns;

create trigger guard_return_needs_real_order
  before insert or update of status, order_id on public.store_returns
  for each row execute function public.guard_return_needs_real_order();

commit;
