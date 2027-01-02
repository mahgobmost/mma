-- 0412: تعريف واحد للأوردر اللي فلوسه «صرف» — في القاعدة كمان، مش في الكود بس.
--
-- العيب المقيس: عميل `01000000000` طلع **1,002,196 ج.م** في `/segments` و**2,181 ج.م** في `/customers`.
-- الفرق 1,000,015 = الأوردر #72 المرتجع. `customer_segment_members` (0107) بتستثني `cancelled` بس،
-- فكل مرتجع داخل في «صرف»؛ و`/customers` بتستخدم `lib/cod/revenue.ts` اللي بتستثني الملغي والمرتجع
-- والمرتجع من الباب، وبتوحّد الإملاءات (`canceled` · «ملغي» · `refused` · «مرفوض»).
--
-- الملف ده بيعرّف **المُنبِّت** بس (دالة جديدة، مش إعادة كتابة دالة حيّة). تغيير جسم
-- `customer_segment_members` عند وكيل القاعدة بنصها الحي: الشرط بيصير
--   `and public.order_counts_as_money(o.status)`
-- بدل `and coalesce(o.status, '') <> 'cancelled'`.
begin;

create or replace function public.order_counts_as_money(p_status text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select lower(btrim(coalesce(p_status, ''))) not in (
    'cancelled', 'canceled', 'ملغي', 'ملغى',   -- اتلغى
    'returned', 'shipment_returned', 'refused', 'مرفوض', 'مرتجع'  -- رجع أو اترفض عند الباب
  );
$$;

revoke all on function public.order_counts_as_money(text) from public;
grant execute on function public.order_counts_as_money(text) to anon, authenticated, service_role;

commit;
