-- 0023_catalogue_messaging_media_offers_qa — 82 -> 93 fields, 11 -> 13 sections.
--
-- Why: five stages produced work the brand brain could not hold. Stage 13 writes the
-- communication matrix and the per-journey-stage messages; stage 18 writes the media
-- blueprint, budget, test map and kill rules; stage 19 writes the landing-page copy and
-- the objection block; stage 20 writes the objection responses for the sales playbook;
-- stage 23 writes its QA findings. Every one of those had nowhere to land, so the output
-- lived in stage_outputs only and never reached the next run.
--
-- Two new sections (media, qa) and nine fields inside the existing sections. Eleven
-- fields, all empty, no default value, and every field carries the question the owner is
-- asked when it is still missing. Existing fields are not touched.
--
-- Rollback: supabase/rollbacks/0023_catalogue_messaging_media_offers_qa.sql

begin;

insert into brand_brain_sections (key, label, order_no) values
  ('media', 'خطة الميديا', 15),
  ('qa',    'فحص الجودة',  16)
on conflict (key) do nothing;

insert into brand_brain_field_defs (section_key, field_key, label, missing_question, order_no) values
  ('messaging', 'channel_matrix',      'مصفوفة التواصل',                  'إيه الرسالة اللي بتتقال في كل قناة وكل مرحلة من رحلة العميل؟', 9),
  ('messaging', 'journey_messages',    'رسائل الرحلة',                    'كل مرحلة في الرحلة بتتكلم إزاي، وإيه اللي مختلف فيها عن اللي قبلها؟', 10),
  ('messaging', 'objection_responses', 'ردود الاعتراضات',                'إيه الرد المكتوب على كل اعتراض بيمنع الشراء؟', 11),
  ('media',     'campaign_blueprint',  'بلوبرنت الحملة',                  'إيه هيكل الحملة: كامبين وأدسِت وإعلانات، وميزانية كل واحد؟', 1),
  ('media',     'budget_plan',         'خطة الميزانية',                   'الميزانية اليومية قد إيه، وبتتوزع إزاي على الحملات؟', 2),
  ('media',     'testing_roadmap',     'خريطة الاختبار',                  'إيه اللي هيتختبر الشهر ده، وإيه اللي يتقاس فيه؟', 3),
  ('media',     'kill_rules',          'قواعد القتل',                     'إمتى توقف إعلان أو كامبين؟ بالرقم.', 4),
  ('offers',    'page_copy',           'كوبي صفحة الهبوط',                'إيه النص النهائي لكل قسم في صفحة البيع؟', 7),
  ('offers',    'objection_handling',  'الرد على الاعتراضات في الصفحة',   'إيه الرد المكتوب جنب كل اعتراض في صفحة البيع؟', 8),
  ('qa',        'consistency_findings','نتايج فحص الاتساق',               'إيه التناقضات اللي لقيتها بين الأصول؟', 1),
  ('qa',        'compliance_findings', 'نتايج فحص الالتزام',              'إيه الادعاءات أو الكلمات اللي خالفت قواعد البراند؟', 2)
on conflict (section_key, field_key) do nothing;

commit;
