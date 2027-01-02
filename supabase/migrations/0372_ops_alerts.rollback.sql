-- رجوع ops_alerts: الدالة الأول، بعدها الجدول. البيانات بتضيع — والتنبيهات مش مصدر حقيقة، فهي أقدم حاجة
-- نقدر نخسرها.
begin;
drop function if exists public.ops_alert_raise(text, text, text, text, jsonb);
drop table if exists public.ops_alerts;
commit;
