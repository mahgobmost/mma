-- 0329_price_change_requests — a price change above the line waits for a second person.
--
-- طلب شوبيفاي #65: تغيير السعر فوق حد معيّن لازم يوافق عليه حد تاني قبل ما ينزل. الفكرة إن السعر هو
-- الرقم اللي كل الأرباح مبنية عليه، وتغيير واحد بالغلط (صفر زيادة، أو رقم في الخانة الغلط) بيغيّر
-- كل التقارير من غير ما حد ياخد باله.
--
-- **الافتراض المؤقت (مش قرار نهائي):** اللي بيعتمد هو أي مستخدم تاني غير اللي عدّل. صاحب النظام لسه
-- بيقرر إذا كان الاعتماد للمالك وحده أو لأي عضو. القرار ده بيغيّر دالة `price_change_decision` بس،
-- ومكتوب هنا عشان لما يتقرر ما ندوّرش في الكود.
--
-- Rollback: supabase/migrations/0329_price_change_requests.rollback.sql

create table if not exists price_change_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  product_id uuid not null references store_products(id) on delete cascade,
  -- السعر على الخيار لما التغيير يبقى على خيار؛ المنتج نفسه لما يبقى على المنتج.
  variant_id uuid references store_variants(id) on delete cascade,
  old_price numeric(12, 2),
  new_price numeric(12, 2) not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid,
  requested_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  note text,
  -- الطلب اللي اتعمل عليه القرار: مين رفض ولا وافق، وليه. السعر اللي بينزل هو `new_price` وقت الطلب،
  -- مش سعر المنتج وقت الاعتماد — وإلا الاعتماد بيبقى على رقم تاني خالص.
  constraint price_change_not_self_decided check (decided_by is null or decided_by <> requested_by)
);

create index if not exists price_change_requests_workspace_idx
  on price_change_requests (workspace_id, status, requested_at desc);
create index if not exists price_change_requests_product_idx
  on price_change_requests (product_id, status);

alter table price_change_requests enable row level security;

-- القراءة لأعضاء المساحة: الشاشة لازم تعرض الطلبات المستنية لحد يعتمدها.
drop policy if exists price_change_requests_read on price_change_requests;
create policy price_change_requests_read on price_change_requests for select to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = price_change_requests.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

-- الإنشاء: أي عضو بيكتب سعر (واللي عدّل بيسجّل طلبه هو).
drop policy if exists price_change_requests_insert on price_change_requests;
create policy price_change_requests_insert on price_change_requests for insert to authenticated
  with check (
    exists (
      select 1 from memberships m
      where m.workspace_id = price_change_requests.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'editor')
        and m.deleted_at is null
    )
  );

-- الاعتماد: حد تاني غير اللي طلب. القيد على مستوى الصف (`decided_by <> requested_by`) بيمنع
-- الاعتماد الذاتي حتى لو حد كتب راوت تاني بينادي التحديث ده.
drop policy if exists price_change_requests_decide on price_change_requests;
create policy price_change_requests_decide on price_change_requests for update to authenticated
  using (
    status = 'pending'
    and exists (
      select 1 from memberships m
      where m.workspace_id = price_change_requests.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'editor')
        and m.deleted_at is null
    )
  )
  with check (decided_by = auth.uid() and decided_by <> requested_by);
