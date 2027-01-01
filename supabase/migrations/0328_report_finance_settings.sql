-- 0328_report_finance_settings — what the money reports need and the database did not have.
--
-- تقرير الأرباح (#64) وكشف شركة الشحن (#66) بيسألوا سؤال واحد: الأوردر ده كلّف كام؟ والحساب محتاج
-- حاجتين مش موجودين في الداتابيز:
--
--   1. إعداد عمولة التحصيل للمساحة (نسبة + مبلغ ثابت). مفيش أي مكان كان فيه الرقم ده، فأي تقرير
--      ربح كان هيحسب «بعد الشحن والـCOD» وهو مش عارف الـCOD أصلًا.
--
--   2. **نسخة من العمولة على الأوردر نفسه وقت التحصيل.** العمولة اتفاق مع شركة الشحن بيتغير،
--      ولو التقرير حسب أوردر السنة اللي فاتت بنسبة النهاردة يبقى رقم غلط بثقة. العمود ده بيتكتب
--      مرة واحدة وقت ما الفلوس تتسجل، والتقرير بيفضّل النسخة على الإعداد الحالي.
--
-- وكذلك حد تغيير السعر (#65) اللي الموافقة بتقارن بيه — إعداد مساحة، مش رقم في الكود.
--
-- Rollback: supabase/migrations/0328_report_finance_settings.rollback.sql

create table if not exists report_finance_settings (
  workspace_id uuid primary key references workspaces(id) on delete cascade,
  -- عمولة التحصيل. Null = مش متظبط (والرقم بيطلع «مش مقاس»)، وصفر = مجانًا (رقم حقيقي).
  cod_fee_percent numeric(6,3) check (cod_fee_percent is null or cod_fee_percent >= 0),
  cod_fee_fixed numeric(12,2) check (cod_fee_fixed is null or cod_fee_fixed >= 0),
  -- اسم شركة الشحن اللي الكشف بيتعمل عليها. نص حر: الشركات بتتغير والأسماء مش قايمة مقفولة.
  carrier_name text,
  -- فوق الرقم ده، تغيير السعر محتاج اعتماد مستخدم تاني. Null = مفيش حد، وكل تغيير بيعدّي.
  price_change_threshold numeric(12,2) check (price_change_threshold is null or price_change_threshold >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table report_finance_settings enable row level security;

drop policy if exists report_finance_settings_read on report_finance_settings;
create policy report_finance_settings_read on report_finance_settings for select to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = report_finance_settings.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

-- الكتابة للمالك وحده: عمولة التحصيل رقم بيدخل في كل تقرير ربح، مش تفضيل شخصي.
drop policy if exists report_finance_settings_write on report_finance_settings;
create policy report_finance_settings_write on report_finance_settings for all to authenticated
  using (is_workspace_owner(report_finance_settings.workspace_id))
  with check (is_workspace_owner(report_finance_settings.workspace_id));

-- ---------- the fee the order was actually charged ----------
--
-- الأعمدة دي بتتكتب وقت التحصيل (مساحة، نسبة، ثابت، والنتيجة). الثلاثة مع بعض عشان التقرير يقدر
-- يقول «اتحسبت بنسبة 2% + 5 وقت التحصيل» بدل ما يقول رقم من غير مصدر.

alter table landing_orders add column if not exists cod_fee numeric(12, 2);
alter table landing_orders add column if not exists cod_fee_percent numeric(6, 3);
alter table landing_orders add column if not exists cod_fee_fixed numeric(12, 2);
