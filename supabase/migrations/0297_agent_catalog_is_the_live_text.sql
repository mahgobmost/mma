-- 0297_agent_catalog_is_the_live_text — الكتالوج اللي بيتزرع منه المساحات الجديدة بياخد النص الفعّال.
--
-- Why: `seed_builtin_agents` بيزرع من `agent_catalog`، والجدول ده فضل بنص 02:38:41Z — يعني قبل
-- `0289`/`0290`/`0292`/`0293` كلهم. فكل مساحة جديدة كانت بتتولد بتعليمة `agent_11` القديمة اللي
-- مابتطلبش لا شعار ولا مكتبة نداءات ولا أسئلة، والبوابة في الكود بتطلب التلاتة.
--
-- الأعمدة الحقيقية: `key`, `rank`, `def` (jsonb), `ver` (jsonb), `created_at`, `updated_at`.
-- **مفيش عمود `source_text`** — النص جوّه `ver->>'source_text'`، والكتابة بـ`jsonb_set`.
--
-- **الاختيار بالأغلبية، مش بالأحدث.** النسخة الأولى من الملف ده كانت بتاخد أحدث نص، وأحدثهم كانت
-- مساحة اتزرعت بالنص القديم — فالقديم كان بيكسب دايمًا (`UPDATE 0`). الأغلبية بتختار الصح من غير ما
-- تعرف مين «الصح»: النص اللي في ٢٦ مساحة بيكسب النص اللي في ٣، وبتفضل صح بعد أي زرع جديد.
--
-- Rollback: supabase/migrations/0297_agent_catalog_is_the_live_text.rollback.sql

begin;

create table if not exists public.agent_catalog_backup_pre_refresh (
  key text primary key,
  source_text text not null,
  saved_at timestamptz not null default now()
);

-- جدول نسخ احتياطي للـrollback بس: مقفول على كل حاجة، ومحدش من المتاجر بيقراه.
alter table public.agent_catalog_backup_pre_refresh enable row level security;
revoke all on public.agent_catalog_backup_pre_refresh from anon, authenticated;

-- النص الأشهر لكل وكيل عبر المساحات. التعادل بيتحل بالأحدث.
--
-- **الفعّالة بس (`av.is_active`)**: النسخ التاريخية بتعدّ ٢٩ للقديم مقابل ٢٦ للصح، فـ`count(*)` على
-- كل الصفوف بيختار القديم. المفتاح في `agent_definitions.key` — `agent_versions` ملهاش عمود `key`.
create or replace view public.agent_text_by_majority as
select key, source_text
  from (
    select d.key,
           av.source_text,
           row_number() over (partition by d.key order by count(*) desc, max(av.created_at) desc) as rn
      from public.agent_versions av
      join public.agent_definitions d on d.id = av.agent_definition_id
     where av.source_text is not null
       and av.is_active
     group by d.key, av.source_text
  ) t
 where rn = 1;

-- عرض مساعد للمايغريشن بس: برومبتات الوكلاء مش حاجة المتاجر بتقراها من هنا.
revoke all on public.agent_text_by_majority from anon, authenticated;

-- كل وكيل في الكتالوج لازم يكون له نص في نسخة واحدة على الأقل — وإلا بنقف ونقول، مش بنعدّي بنص قديم.
do $$
declare
  bad integer;
begin
  select count(*) into bad
    from public.agent_catalog c
   where not exists (select 1 from public.agent_text_by_majority m where m.key = c.key);
  if bad > 0 then
    raise exception 'catalog_without_any_text: % وكيل في الكتالوج ملوش أي نص في agent_versions — الزرع هيدّي مساحات جديدة تعليمة ناقصة', bad;
  end if;
end $$;

-- اللي هيتغيّر بس هو اللي بيتحفظ، عشان الـrollback مايلامسش صفوف مالهاش علاقة.
insert into public.agent_catalog_backup_pre_refresh (key, source_text)
select c.key, c.ver->>'source_text'
  from public.agent_catalog c
  join public.agent_text_by_majority m on m.key = c.key
 where c.ver ? 'source_text'
   and c.ver->>'source_text' is distinct from m.source_text
on conflict (key) do nothing;

update public.agent_catalog c
   set ver = jsonb_set(c.ver, '{source_text}', to_jsonb(m.source_text)),
       updated_at = now()
  from public.agent_text_by_majority m
 where m.key = c.key
   and c.ver->>'source_text' is distinct from m.source_text;

commit;
