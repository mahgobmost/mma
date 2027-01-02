-- rollback لـ 0380_profit_report.
--
-- الدالة جديدة: محدش بيندهها غير تقرير الربح الجديد، و`profit_report` مالهاش أي كتابة — قراية بس.
-- إسقاطها بيرجّع الحالة اللي كانت بالحرف (الراوت القديم بيقرا الصفحات بنفسه)، ومفيش بيانات بتتغيّر.
begin;
drop function if exists public.profit_report(uuid, timestamptz, timestamptz);
commit;
