-- الرنات القديمة شغّلت وكيل غلط: المفتاح كان `agent_{رقم - 2}`.
--
-- الإصلاح في الكود بيمنع التكرار (المفتاح بيتبني في `lib/agents/keys.ts` وبس). الملف ده بيعالج
-- اللي اتولد غلط قبل كده، وبيفرّق بين حاجتين:
--
--   1) تعريف الوكيل نفسه: بيقدر يتصلّح بثقة، لأن اسمه هو عنوان البرومت حرفيًا، والعنوان معاه رقمه.
--      فصف اسمه 'POSITIONING AGENT (Chief Brand Strategist)' ومفتاحه `agent_8` مضمون إن رقمه ١٠.
--   2) تاريخ الرنات (run_stages · stage_calls): **مش بيتغيّر**. اللي اتنفّذ اتنفّذ ببرومت الوكيل
--      الغلط، وتغيير المفتاح عليه بيخلّي سجل مزوّر: هيقول إن وكيل التموضع عمل البحث، وهو معملش.
--      السكربت بيعدّهم وبيطبعهم بس، والقرار للمستخدم: يسيبهُم معلّمين كتاريخ غير موثوق، أو يعيد
--      تشغيلهم. مفيش إعادة تعيين صامتة.

-- الخطوة ١: تعريفات اتولدت بإزاحة ٢ — نعرفها من الاسم مقابل سجل البرومتات.
create temp table offset_defs on commit drop as
select d.id, d.workspace_id, d.key as wrong_key,
       'agent_' || (r.number)::text as right_key,
       d.name
from public.agent_definitions d
join public.prompt_registry r
  on r.kind = 'agent' and r.version = 1 and r.title = d.name
where d.key = 'agent_' || (r.number - 2)::text;

-- خطوة ٢: نصلّح بس اللي مفيش صف بنفس المفتاح الصح في نفس المساحة (وإلا يبقى دمج محتاج قرار).
with safe as (
  select o.*
  from offset_defs o
  where not exists (
    select 1 from public.agent_definitions e
    where e.workspace_id = o.workspace_id and e.key = o.right_key
  )
)
update public.agent_definitions d
   set key = s.right_key,
       order_no = substring(s.right_key from 7)::int,
       updated_at = now()
  from safe s
 where d.id = s.id;

-- خطوة ٣: الأرقام — تتطبع عشان التقرير يبقى من القاعدة مش من التقدير.
do $$
declare fixed int; blocked int; stages int; calls int;
begin
  select count(*) into fixed from offset_defs o
   where exists (select 1 from public.agent_definitions d where d.id = o.id and d.key = o.right_key);
  select count(*) into blocked from offset_defs o
   where exists (select 1 from public.agent_definitions d where d.id = o.id and d.key = o.wrong_key);
  select count(*) into stages from public.run_stages where agent_key ~ '^agent_[0-9]+$';
  select count(*) into calls from public.stage_calls;
  raise notice 'اتصلّح: % · محتاج قرار (المفتاح الصح موجود): % · صفوف مراحل: % · نداءات: %', fixed, blocked, stages, calls;
end $$;

-- تشخيص للتاريخ: المراحل اللي مفتاحها مالوش تعريف في نفس المساحة، أو اللي مفتاحها يشير لوكيل
-- اسمه مش اسم الوكيل اللي المفروض يشتغل. دي قايمة للمستخدم، مش تعديل.
create or replace view public.legacy_offset_stages as
select s.workspace_id, s.run_id, s.stage_no, s.agent_key, s.status,
       d.name as definition_name, s.created_at
from public.run_stages s
left join public.agent_definitions d
  on d.workspace_id = s.workspace_id and d.key = s.agent_key
where d.id is null
order by s.created_at desc;
