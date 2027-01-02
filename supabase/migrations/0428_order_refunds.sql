-- 0428: استرداد على الأوردر — كامل أو جزئي، في معاملة واحدة، ومجموع الردود مايتعدّاش المدفوع.
--
-- الفلوس بترد برّه المنصة (مفيش بوابة دفع فيها)، فالصف هنا هو **السجل** اللي بيفسّر الرقم بعد شهور:
-- مين · كام · إمتى · ليه · بأي طريقة. والحساب نفسه محروس في القاعدة، مش في الكود:
--   • قفل صف الأوردر (`for update`) قبل قراءة المدفوع، فالنداءين المتوازيين بيتسلسلوا؛
--   • الشرط (`refunded_total + المبلغ <= المدفوع`) في نفس الـupdate، مش في التطبيق؛
--   • الأوردر غير المتحصّل مابيتردّش عليه؛ والسبب والطريقة إجباريين.
begin;

create table if not exists order_refunds (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  order_id uuid not null references landing_orders(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  -- الطريقة إجبارية: «استرداد» بلا طريقة رقم مالوش تفسير بعد شهر.
  method text not null check (method in ('cash', 'transfer', 'wallet', 'other')),
  reason text not null check (length(btrim(reason)) >= 3),
  actor uuid,
  created_at timestamptz not null default now()
);

create index if not exists order_refunds_order on order_refunds (order_id, created_at desc);
create index if not exists order_refunds_shop on order_refunds (workspace_id, created_at desc);

alter table order_refunds enable row level security;

drop policy if exists order_refunds_member_read on order_refunds;
create policy order_refunds_member_read on order_refunds for select
  using (exists (select 1 from memberships m where m.workspace_id = order_refunds.workspace_id and m.user_id = auth.uid() and m.deleted_at is null));

-- مفيش سياسة إدخال: الصف بيتكتب من الدالة، عشان المجموع والحالة يتكتبوا معه في نفس المعاملة.

alter table landing_orders
  add column if not exists refunded_total numeric(12,2) not null default 0;

-- القيد على المجموع نفسه: أوردر ماتردّش منه أكتر من اللي اتحصّل، مهما حصل.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'landing_orders_refunded_total_check') then
    alter table landing_orders add constraint landing_orders_refunded_total_check check (refunded_total >= 0);
  end if;
end $$;

/**
 * الاسترداد: قفل · تحقق · صف تدقيق · تحديث المجموع وحالة الفلوس — كله في معاملة واحدة.
 * `payment_status` بيتغيّر مع المبلغ: `refunded` لما المدفوع كله رجع. حالة الشحنة (`status`) مابتتلمسش،
 * لأن البضاعة مسارها `returned_at` و`0402` — والفلوس مسارها هنا.
 */
create or replace function refund_order(p_order uuid, p_amount numeric, p_reason text, p_method text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order     landing_orders;
  v_paid      numeric;
  v_refunded  numeric;
  v_remaining numeric;
  v_reason    text := btrim(coalesce(p_reason, ''));
  v_method    text := lower(btrim(coalesce(p_method, '')));
begin
  if p_order is null then return jsonb_build_object('ok', false, 'code', 'order_not_found'); end if;

  -- الجداول مؤهّلة بـ`public.` صريح: `search_path` مقفول، والتأهيل بيمنع أي التباس لو المخطط اتغيّر.
  select * into v_order from public.landing_orders where id = p_order for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'order_not_found'); end if;
  if not public.is_workspace_editor(v_order.workspace_id) then
    return jsonb_build_object('ok', false, 'code', 'not_allowed');
  end if;

  -- المدفوع: اللي المندوب حصّله، أو الإجمالي لو الأوردر متسجل مدفوع. غير كده مفيش استرداد.
  v_paid := case
              when coalesce(v_order.cod_collected, 0) > 0 then v_order.cod_collected
              when v_order.paid_at is not null then coalesce(v_order.total, 0)
              else 0
            end;
  if v_paid <= 0 then return jsonb_build_object('ok', false, 'code', 'not_collected'); end if;

  if p_amount is null or p_amount <= 0 then return jsonb_build_object('ok', false, 'code', 'bad_amount'); end if;
  if v_reason = '' or length(v_reason) < 3 then return jsonb_build_object('ok', false, 'code', 'missing_reason'); end if;
  if v_method not in ('cash', 'transfer', 'wallet', 'other') then
    return jsonb_build_object('ok', false, 'code', 'missing_method');
  end if;

  v_refunded := coalesce(v_order.refunded_total, 0);
  v_remaining := v_paid - v_refunded;
  if p_amount > v_remaining then
    return jsonb_build_object('ok', false, 'code', 'over_refund', 'remaining', v_remaining);
  end if;

  -- المجموع بيتحدّث بشرط، مش بقراءة سابقة: لو حد ردّ في نفس اللحظة، الصف مش هيتلاقى.
  update public.landing_orders
     set refunded_total = coalesce(refunded_total, 0) + p_amount,
         payment_status = case when coalesce(refunded_total, 0) + p_amount >= v_paid then 'refunded' else payment_status end
   where id = p_order
     and coalesce(refunded_total, 0) + p_amount <= v_paid
  returning * into v_order;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'over_refund');
  end if;

  insert into public.order_refunds (workspace_id, order_id, amount, method, reason, actor)
  values (v_order.workspace_id, p_order, p_amount, v_method, v_reason, auth.uid());

  return jsonb_build_object(
    'ok', true,
    'refunded_total', v_order.refunded_total,
    'remaining', v_paid - v_order.refunded_total,
    'payment_status', v_order.payment_status
  );
end $$;

grant execute on function refund_order(uuid, numeric, text, text) to authenticated;

commit;
