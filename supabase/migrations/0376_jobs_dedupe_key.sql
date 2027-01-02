-- وظايف مكررة: نفس الجدولة كانت تكتب صف مهمة مرتين.
--
-- العيب: `schedules/tick` بيكتب صف المهمة، وبعدين بيحرّك `next_run_at`. لو الحركة فشلت — أو العملية وقعت
-- بين الاتنين — الجدولة تفضل due، والدورة اللي بعدها بتكتب **صف تاني** لنفس الشغل. ومفيش أي مفتاح فريد
-- على `jobs` يمنع ده (دورت على كل الميجريشنات: صفر).
--
-- الإصلاح: عمود `dedupe_key` وفهرس فريد عليه. المفتاح بيوصف **تشغيلة معيّنة** للجدولة
-- (`schedule:<id>:<run_after>`)، فإعادة كتابة نفس التشغيلة بترتد، والتشغيلة الجاية ليها مفتاح مختلف.
-- `null` مسموح ومتكرر (الفهرس جزئي): كل المهام اللي مش جدولة (تصدير، تقرير) مالهاش مفتاح ومابتتأثرش.
begin;

alter table public.jobs add column if not exists dedupe_key text;

create unique index if not exists jobs_dedupe_key_uidx
  on public.jobs (dedupe_key)
  where dedupe_key is not null;

commit;
