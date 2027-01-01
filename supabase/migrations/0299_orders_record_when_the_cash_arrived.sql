-- 0299_orders_record_when_the_cash_arrived — «متحصّل» بقى من `payment_status`، فلازم يبقى للتحصيل تاريخ.
--
-- القرار: التلات أرقام مفصولة — مبيعات (`status = delivered`) · متحصّل (`payment_status = 'paid'`) ·
-- مع المندوب (`delivered` و`not paid`). والتحصيل **مابيحصلش لوحده**: المندوب بيحصّل، والتاجر بيسجّل
-- التسوية. من غير تاريخ، الرقم مش قابل للمراجعة: «414 متحصّل» ومش عارف امتى ولا من مين.
--
-- الأعمدة الحقيقية على الحي (٤٦ عمود في `landing_orders`): `payment_status` NOT NULL افتراضي `unpaid`،
-- `cod_collected numeric >= 0` nullable، ومفيش `paid_at` ولا أي اسم قريب في أي جدول.
--
-- Rollback: supabase/migrations/0299_orders_record_when_the_cash_arrived.rollback.sql

begin;

alter table public.landing_orders add column if not exists paid_at timestamptz;

comment on column public.landing_orders.paid_at is
  'لحظة تسجيل التحصيل. بيتحط مع payment_status = paid و cod_collected، وبيترجع null لو التحصيل اتلغى.';

-- الصفوف القديمة مالهاش تاريخ، وده مقبول: التحصيل اللي حصل قبل العمود مش مسجّل، ومش هنخترعله وقت.

commit;
