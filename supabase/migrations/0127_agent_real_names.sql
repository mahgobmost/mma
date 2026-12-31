-- أسماء الوكلاء الحقيقية بدل «وكيل 8».
--
-- المصدر مش الرقم: كل اسم هنا مبني على دور الوكيل الفعلي، مقروء من مكانين في الريبو:
--   1) `data/skills/agent-skills.json` — كل مهارة مربوطة بمفتاح وكيل (`stage`)، فمجموعة مهارات
--      المفتاح هي وظيفته: `agent_10` كل مهاراته `strategy.positioning-*` ⇒ وكيل التموضع.
--   2) `supabase/migrations/0012_prompt_titles.sql` — عناوين البرومتات بأرقامها.
-- وحيث تعارضا، المهارات والكود هما الحكم: `lib/runs/...` بيسمّي `agent_26` الناقد، ومهارات
-- `agent_26` كلها `critic.*`، في حين أن رقم 26 في سجل البرومتات اسمه CONTEXT DISTRIBUTION ENGINE.
-- يعني الرقم مش المفتاح، والمفتاح هو اللي بيتقرا في الكود.
--
-- المفاتيح من agent_28 وطالع مش موجودة في الريبو خالص — دي في الداتابيز بس، وأسماؤها محتاجة
-- نص برومت كل واحد منها. السكربت بيسيبها زي ما هي بدل ما يخترع لها اسماً.

update public.agent_definitions set name = v.name, updated_at = now()
from (values
  ('agent_8',  'وكيل أبحاث السوق'),
  ('agent_9',  'وكيل الجمهور'),
  ('agent_10', 'وكيل التموضع'),
  ('agent_11', 'وكيل الرسالة'),
  ('agent_12', 'استراتيجي التواصل'),
  ('agent_13', 'استراتيجي المحتوى'),
  ('agent_14', 'المدير الإبداعي'),
  ('agent_15', 'كاتب الكوبي'),
  ('agent_16', 'مدير شراء الميديا'),
  ('agent_17', 'متخصص تحسين التحويل'),
  ('agent_18', 'مدير المبيعات'),
  ('agent_19', 'مدير دورة حياة العميل'),
  ('agent_20', 'محلّل التسويق'),
  ('agent_21', 'مسؤول الجودة'),
  ('agent_22', 'محسّن النمو'),
  ('agent_23', 'مدير التسويق (المنسّق)'),
  ('agent_24', 'وكيل البراند'),
  ('agent_25', 'وكيل الفيديو'),
  ('agent_26', 'الناقد'),
  ('agent_27', 'وكيل العرض')
) as v(key, name)
where public.agent_definitions.key = v.key;

-- اللي لسه من غير اسم حقيقي، بعددهم، عشان الرقم اللي في التقرير يكون من القاعدة مش من الدماغ.
do $$
declare left_over int; named int;
begin
  select count(*) into left_over from public.agent_definitions where key !~ '^agent_(8|9|1[0-9]|2[0-7])$';
  select count(*) into named from public.agent_definitions where key ~ '^agent_(8|9|1[0-9]|2[0-7])$';
  raise notice 'اتسمّى: % · لسه: %', named, left_over;
end $$;
