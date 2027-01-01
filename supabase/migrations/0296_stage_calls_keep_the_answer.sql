-- 0296_stage_calls_keep_the_answer — كل نداء بيحفظ الرد الخام اللي رجع، مش عدّاد حقول ناقصة بس.
--
-- Why: `agent_11` فشل بـ«١٣ حقل مطلوب ناقص» والمرحلة خلصت في ٦ ثواني. مفيش رد خام متسجل، فمش عارفين
-- هل الموديل ردّ كائن صغير، ولا الرد رجع فاضي، ولا الـparse رجّع `{}` من نص مش JSON. الرسالة كانت بتقول
-- «الرد ناقص» وهي مش شايفة الرد.
--
-- `stage_calls` كان موجود من `0018` وفاضي: `executeStage` بيرجّع قايمة النداءات والراوت كان بيرميها.
-- العمودين دول بيخلوا الصف يقول الرد نفسه، وطوله الأصلي حتى لو اتقص.
--
-- Rollback: supabase/migrations/0296_stage_calls_keep_the_answer.rollback.sql

begin;

alter table public.stage_calls
  -- أول وآخر ٢٠٠٠ حرف لو الرد أطول من ٤٠٠٠: القطع بيبان في الطرفين، والوسط أقل ما يفيد.
  add column if not exists raw_text text,
  -- الطول الحقيقي قبل القص. `raw_text` أطول منه معناها إن الرد اتقص، والرقم ده هو اللي يقول كام.
  add column if not exists raw_chars int check (raw_chars is null or raw_chars >= 0);

commit;
