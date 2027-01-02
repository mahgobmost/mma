-- 0429: رسوم التحصيل ليها اسم واحد على `landing_orders`.
--
-- **العيب المقيس (٢ يناير):** أوردر حقيقي اتدفع فيه تحصيل ١٥ جنيه: `fee = 15` و`total = 414` في الصف،
-- **و`cod_fee = null` · `cod_fee_fixed = null` · `cod_fee_percent = null`**. اللي بيقرا `cod_fee` مباشرة
-- (استعلام SQL، أو شاشة جديدة) بيشوف «—» على أوردر اتدفع فيه فلوس.
--
-- **الحقيقة:** العمود اللي بيتكتب هو `fee` (بيحسبه `order_place`)، والتقارير بتقراه بالاسم ده وبتسمّيه
-- `cod_fee` للشاشة من مكان واحد (`lib/reports/order-columns.ts`). الأعمدة التلاتة القديمة **مابيتكتبش
-- فيها حد** — أعمدة ميتة، والاسم اللي مفيش وراه رقم أسوأ من الاسم الغايب.
--
-- **الملف ده بيمسحهم، بشرط:** لو فيه صف واحد فيهم قيمة، **مايتشالش حاجة** وبيتسجّل إشعار — لأن ساعتها
-- فيه كاتب مش عارفينه، والقرار محتاج يشوفه مش يتشال.
--
-- Rollback: supabase/migrations/0429_the_collection_fee_has_one_name.rollback.sql
do $do$
declare
  used bigint;
begin
  select count(*) into used
    from public.landing_orders
   where cod_fee is not null
      or cod_fee_fixed is not null
      or cod_fee_percent is not null;

  if used > 0 then
    raise notice '0429: % صف فيهم قيمة في الأعمدة القديمة — ماتشالش. راجعهم الأول.', used;
    return;
  end if;

  -- `fee` هو المصدر، والاسم على الشاشة `cod_fee` من `lib/reports/order-columns.ts`.
  execute 'comment on column public.landing_orders.fee is ''رسوم التحصيل الفعلية على الأوردر (المصدر الوحيد). NULL = مش متسق، مش صفر.''';
  alter table public.landing_orders drop column if exists cod_fee;
  alter table public.landing_orders drop column if exists cod_fee_fixed;
  alter table public.landing_orders drop column if exists cod_fee_percent;
end
$do$;
