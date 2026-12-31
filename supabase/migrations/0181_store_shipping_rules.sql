-- 0181_store_shipping_rules.sql
--
-- قواعد التوصيل (شحن مجاني فوق كذا، ورسوم الدفع عند الاستلام) كانت بتتحفظ في جسم صفحة المتجر بس:
-- `landing_pages.body.options.shippingRules`. الأسعار نفسها (`shipping_rates`) بقت مصدر حيّ من 0117،
-- والقواعد فضلت ورا. النتيجة في مساحة فيها أكتر من متجر: شاشة الشحن بتحفظ على صفحة واحدة، وكل متجر
-- بيقرا صفحته — والمتجر اللي صفحته ما اتكتبتش عليه القواعد بيفضل من غيرها، يعني الشحن المجاني ورسوم
-- التحصيل بيختفوا من الأوردر من غير ما حد يعرف.
--
-- الجدول ده بيبقى المصدر الحيّ. الكود بيقراه الأول، ولو مش موجود (أو مفيش صف) بيرجع لجسم الصفحة زي
-- دلوقتي — فالترتيب آمن في أي اتجاه: جدول فاضي + كود جديد = نفس السلوك القديم بالحرف.
--
-- والأسعار بتتقرا بنفس الطريقة: دالة `security definer` للزائر، لأن الجدول مقفول على الزوار.

create table if not exists public.store_shipping_rules (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  free_over numeric(12,2) check (free_over is null or free_over >= 0),
  cod_fee numeric(12,2) check (cod_fee is null or cod_fee >= 0),
  updated_at timestamptz not null default now()
);

alter table public.store_shipping_rules enable row level security;

-- القراءة والكتابة لأعضاء مساحة العمل نفسها، بنفس شرط `shipping_rates`.
drop policy if exists store_shipping_rules_read on public.store_shipping_rules;
create policy store_shipping_rules_read on public.store_shipping_rules for select to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.workspace_id = store_shipping_rules.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists store_shipping_rules_write on public.store_shipping_rules;
create policy store_shipping_rules_write on public.store_shipping_rules for all to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.workspace_id = store_shipping_rules.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  )
  with check (
    exists (
      select 1 from public.memberships m
      where m.workspace_id = store_shipping_rules.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

-- الواجهة بتقرا كزائر: الدالة بترد لمساحة عندها متجر منشور بس، زي `store_shipping_rates`.
create or replace function public.store_shipping_rules(p_ws uuid)
returns table (free_over numeric, cod_fee numeric)
language sql
security definer
set search_path to 'public'
as $$
  select r.free_over, r.cod_fee
    from public.store_shipping_rules r
   where r.workspace_id = p_ws
     and exists (
       select 1 from public.landing_pages p
        where p.workspace_id = p_ws
          and p.body->>'slug' is not null
     )
$$;

revoke execute on function public.store_shipping_rules(uuid) from public;
grant execute on function public.store_shipping_rules(uuid) to anon, authenticated, service_role;

-- تعبئة أولية من الصفحة الأحدث لكل مساحة: نفس القيمة اللي المتجر بيقراها النهاردة، فمفيش رقم بيتغيّر.
-- القيم الفاضية أو الأصفار أو السالبة بتتحوّل null (يعني «مفيش قاعدة»)، مش صفر.
insert into public.store_shipping_rules (workspace_id, free_over, cod_fee)
select distinct on (p.workspace_id)
       p.workspace_id,
       case when (p.body->'options'->'shippingRules'->>'freeOver') ~ '^[0-9]+(\.[0-9]+)?$'
             and (p.body->'options'->'shippingRules'->>'freeOver')::numeric > 0
            then (p.body->'options'->'shippingRules'->>'freeOver')::numeric end,
       case when (p.body->'options'->'shippingRules'->>'codFee') ~ '^[0-9]+(\.[0-9]+)?$'
             and (p.body->'options'->'shippingRules'->>'codFee')::numeric > 0
            then (p.body->'options'->'shippingRules'->>'codFee')::numeric end
  from public.landing_pages p
 where p.body->>'slug' is not null
   and p.body->'options'->'shippingRules' is not null
 order by p.workspace_id, p.created_at desc
on conflict (workspace_id) do nothing;
