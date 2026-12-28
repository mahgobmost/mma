-- The messaging strategist's three missing deliverables.
--
-- The spec names a tagline, a CTA library and an FAQ beside the core message, and the stage wrote
-- the core message and stopped. The TypeScript catalog can carry them, but the database guard
-- (`0017_brand_brain_catalog_guard`) refuses any key that is not in `brand_brain_field_defs`, so a
-- field added to the code alone is a field nobody can save. These three rows are what make the
-- catalog change storable; the code that fills them ships only after this is applied.
insert into brand_brain_field_defs (section_key, field_key, label, field_type, missing_question, columns, order_no) values
  ('messaging', 'tagline', 'الشعار', 'text',
   'إيه الشعار اللي بيقعد في دماغ العميل؟ (٨ كلمات أو أقل)', null, 80),
  ('messaging', 'cta_library', 'مكتبة النداءات (CTA)', 'list',
   'إيه النداءات الجاهزة لكل قناة وكل مرحلة وعي؟',
   '[{"key":"text","label":"نص النداء"},{"key":"channel","label":"القناة"},{"key":"awareness","label":"مرحلة الوعي"},{"key":"when","label":"امتى تستخدمه"}]'::jsonb, 81),
  ('messaging', 'faq', 'الأسئلة الشائعة (رسائل)', 'list',
   'إيه الأسئلة اللي بتتكرر من الجمهور بكلامه هو؟',
   '[{"key":"question","label":"السؤال"},{"key":"answer","label":"الرد"},{"key":"objection","label":"الاعتراض اللي بيغطيه"}]'::jsonb, 82)
on conflict (section_key, field_key) do nothing;
