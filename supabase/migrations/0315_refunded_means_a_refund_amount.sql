-- 0315 — مرتجع بحالة «مردود» لازم يكون له مبلغ.
--
-- المقيس: `store_returns.amount` يقبل `null`. المرتجعات النهاردة **10 صفوف**:
-- 4 مبلغهم `null` وكلهم `status='received'` (سليم — لسه ماتردّش)، و6 `refunded`
-- كلهم بمبالغ. يعني **صفر حالة متأثرة** — بس الباب مفتوح: صف `refunded` بلا مبلغ
-- بيعدّي من فحص الحد (`guard_refund_cap` بيحسبه `coalesce(amount,0)` = صفر)،
-- والتقرير يحسبه مردود بصفر → فلوس مردودة ومش ظاهرة.
--
-- القيد بيقفل الباب ده بس: `received` بلا مبلغ يفضل مسموح (لسه ماتردّش).
--
-- **تبعية على الكود:** لو الشاشة بتقدر تبعت `refunded` بلا مبلغ، القيد هيرفض
-- برسالة قاعدة. المفتاح في الـAPI هو اسم العمود: `amount` — لازم يبقى إلزامي
-- في الشاشة لما الحالة تبقى «مردود»، برسالة واضحة قبل الحفظ.

begin;

alter table public.store_returns drop constraint if exists store_returns_refunded_needs_amount;
alter table public.store_returns
  add constraint store_returns_refunded_needs_amount
  check (status <> 'refunded' or coalesce(amount, 0) > 0);

commit;
