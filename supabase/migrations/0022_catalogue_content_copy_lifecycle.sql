-- 0022_catalogue_content_copy_lifecycle — the three sections the catalogue was missing.
--
-- Why: stages 14 (Content), 17 (Copywriter) and 21 (Lifecycle) had nowhere to write. Their
-- proposals were dropped as unknown_field, so three agents produced work the brand brain
-- could not hold. Twelve fields, added empty — no default value, nothing fabricated — and
-- every field carries the question the owner is asked when it is still missing.
--
-- Rollback: supabase/rollbacks/0022_catalogue_content_copy_lifecycle.sql

insert into brand_brain_sections (key, label, order_no) values
  ('content', 'المحتوى', 12),
  ('copy', 'الكوبي', 13),
  ('lifecycle', 'دورة حياة العميل', 14)
on conflict (key) do nothing;

insert into brand_brain_field_defs (section_key, field_key, label, missing_question, order_no) values
  ('content', 'pillars',   'محاور المحتوى',    'إيه المحاور اللي المحتوى بيتكلم فيها بشكل متكرر؟', 1),
  ('content', 'calendar',  'تقويم النشر',      'إيه اللي بيتنشر في الشهر، على أي قناة، وفي أي يوم؟', 2),
  ('content', 'formats',   'أشكال المحتوى',    'إيه الأشكال اللي بتشتغل عندك (فيديو قصير، صورة، ستوري، كلام)؟', 3),
  ('content', 'frequency', 'وتيرة النشر',      'بتنشر كام مرة في الأسبوع فعليًا؟', 4),
  ('copy', 'ads',          'نص الإعلانات',     'إيه النص النهائي اللي بيتحط في الإعلانات؟', 1),
  ('copy', 'captions',     'الكابشن',          'إيه الكابشن اللي بيتنشر مع الصور والفيديوهات؟', 2),
  ('copy', 'scripts',      'سكريبتات الفيديو', 'إيه السكريبت النهائي للفيديوهات القصيرة؟', 3),
  ('copy', 'whatsapp',     'رسائل واتساب',     'إيه نص الرسائل اللي بتبعت على واتساب؟', 4),
  ('lifecycle', 'flows',    'التدفقات',        'إيه الرسائل اللي بتتبعت للعميل قبل الطلب وبعده؟', 1),
  ('lifecycle', 'triggers', 'المشغّلات',       'إيه اللي بيشغّل كل رسالة (حدث أو مدة)؟', 2),
  ('lifecycle', 'messages', 'نصوص الرسائل',    'إيه نص كل رسالة في الرحلة؟', 3),
  ('lifecycle', 'goals',    'أهداف التدفقات',  'كل تدفق بيحقق إيه بالرقم؟', 4)
on conflict (section_key, field_key) do nothing;
