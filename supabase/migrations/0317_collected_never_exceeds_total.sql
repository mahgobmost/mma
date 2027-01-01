-- 0317: الفلوس المحصّلة ماتكونش أكتر من إجمالي الأوردر.
-- أوسع فحص على cod_collected: بيقفل أي حالة «تحصيل أكبر من الإجمالي» —
-- سواء الإجمالي اتعدّل لتحت بعد التحصيل، أو التحصيل اتكتب غلط، أو خصم اتضاف بعد التحصيل.
-- الحالة الحالية على الحي: 0 صفوف مخالفة من 128.
alter table public.landing_orders
  add constraint landing_orders_collected_within_total
  check (cod_collected is null or total is null or cod_collected <= total);
