-- مفتاح تكرار على الأوردرات: نفس الطلب اتبعت مرتين = أوردر واحد.
-- (بلا رقم — الباني بيخصصه.)
--
-- العقد (lib/orders/idempotency.ts): الستورفرنت بيولّد `crypto.randomUUID()` مرة لكل محاولة شراء
-- وبيبعته في `x-idempotency-key`؛ إعادة الإرسال بتبعت نفس المفتاح، والشراء الجديد بيعمل مفتاح جديد.
-- اللي بيتعمله hash هو **بصمة الطلب** (منتج/كمية/تليفون وطني/إجمالي/محافظة/كوبون) مش المفتاح.
-- ومفتاح غايب **مايرفضش أوردر**: بيتسجل `missing` عشان يبان في العدّ إن العقد مش متطبق.
--
-- الفخ اللي العمود لوحده بيموته: لو الراوت مش بيبعت مفتاح، كل الصفوف `null` والفهرس الجزئي مش بيمنع
-- حاجة. عشان كده العمود مش موجود لوحده: معاه دالة استعلام ودالة بصمة، والوصل سطرين في الراوت.
begin;

alter table public.landing_orders add column if not exists idempotency_key text;
alter table public.landing_orders add column if not exists idempotency_status text not null default 'missing';
alter table public.landing_orders add column if not exists idempotency_fingerprint text;

alter table public.landing_orders drop constraint if exists landing_orders_idempotency_status_check;
alter table public.landing_orders add constraint landing_orders_idempotency_status_check
  check (idempotency_status in ('keyed', 'missing', 'invalid'));

-- الفهرس الفريد الجزئي: صفوف بلا مفتاح (`null`) مش داخلة، فمفيش تعارض على الأوردرات القديمة.
create unique index if not exists landing_orders_idempotency_key_idx
  on public.landing_orders (workspace_id, idempotency_key)
  where idempotency_key is not null;

-- الاستعلام اللي الراوت بيناديه قبل الإدخال. `security invoker` فالـRLS بيتطبّق: مفتاح مساحة تانية
-- مايرجّعش أوردر مساحة تانية حتى لو حد خمّن المفتاح.
create or replace function public.order_by_idempotency(p_workspace uuid, p_key text)
returns table (id uuid, idempotency_fingerprint text)
language sql
stable
security invoker
set search_path = public
as $$
  select o.id, o.idempotency_fingerprint
    from public.landing_orders o
   where o.workspace_id = p_workspace
     and o.idempotency_key = lower(btrim(coalesce(p_key, '')))
   limit 1
$$;

revoke all on function public.order_by_idempotency(uuid, text) from public, anon;
grant execute on function public.order_by_idempotency(uuid, text) to authenticated, service_role;

commit;
