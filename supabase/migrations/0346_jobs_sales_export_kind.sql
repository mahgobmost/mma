-- نوع مهمة جديد: تصدير المبيعات.
--
-- تصدير ١٠٠ ألف أوردر مش بيتعمل في رد واحد (اتقاس: الـWorker بيقطع عند ٣٤ ألف صف في ٣٢.٧ ثانية، والملف
-- بيوصل ناقص بلا علامة)، فبقى صف في `jobs`. القيد على `kind` كان مسمّي الأنواع المعروفة بس، فالمهمة
-- الجديدة كانت هتترفض بـ23514 قبل ما تشتغل.
--
-- التنمير: ٠٣٤٣–٠٤٥ متطبّقة على القاعدة الحية من غير ملفات في الريبو (شغل وكيل القاعدة)، فالتنمير هنا
-- بيكمّل من بعدهم ومش بيعيد رقم متطبّق.
alter table jobs drop constraint if exists jobs_kind_check;
alter table jobs add constraint jobs_kind_check
  check (kind in ('research','strategy','assets','optimization','report','export','autofill','sales_export'));
