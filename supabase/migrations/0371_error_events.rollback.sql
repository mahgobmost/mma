-- رجوع error_events: الجدول بس. السياسات والفهارس بتسقط معاه.
-- البيانات بتضيع — والسجل ده مش مصدر حقيقة، عشان كده هو أرخص حاجة تتشال لو احتاجنا نرجع.
begin;
drop table if exists public.error_events;
commit;
