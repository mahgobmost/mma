-- 0297_agent_catalog_is_the_live_text — الكتالوج اللي بيتزرع منه المساحات الجديدة بياخد النص الفعّال.
--
-- Why: `seed_builtin_agents` بيزرع من `agent_catalog`، والجدول ده فضل بنص 02:38:41Z — يعني قبل
-- `0289`/`0290`/`0292`/`0293` كلهم. فكل مساحة جديدة كانت بتتولد بتعليمة `agent_11` القديمة اللي
-- مابتطلبش لا شعار ولا مكتبة نداءات ولا أسئلة، والبوابة في الكود بتطلب التلاتة. الموديل كان بياخد
-- تعليمة ناقصة ويتحاسب على عقد كامل.
--
-- الأعمدة الحقيقية على الحي: `key`, `rank`, `def` (jsonb), `ver` (jsonb), `created_at`, `updated_at`.
-- **مفيش عمود `source_text`** — النص جوّه `ver->>'source_text'`، والكتابة بـ`jsonb_set`.
--
-- الاتجاه واحد: `agent_versions` (النص اللي التشغيل بيقراه فعلًا) هو الأصل، والكتالوج بياخد منه.
-- النص القديم بيتحفظ في `agent_catalog_backup_pre_refresh` فالـrollback بيرجّعه بالحرف.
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

-- اللي هيتغيّر بس هو اللي بيتحفظ، عشان الـrollback مايلامسش صفوف مالهاش علاقة.
insert into public.agent_catalog_backup_pre_refresh (key, source_text)
select c.key, c.ver->>'source_text'
  from public.agent_catalog c
 where c.ver ? 'source_text'
   and exists (
     select 1
       from public.agent_definitions d
       join public.agent_versions av on av.agent_definition_id = d.id and av.is_active
      where d.key = c.key
        and c.ver->>'source_text' is distinct from av.source_text
   )
on conflict (key) do nothing;

-- كل وكيل في الكتالوج لازم يكون له نص فعّال — وإلا المايغريشن بتقف وتقول، مش بتعدّي بنص قديم.
do $$
declare
  bad integer;
begin
  select count(*) into bad
    from public.agent_catalog c
   where not exists (
     select 1
       from public.agent_definitions d
       join public.agent_versions av on av.agent_definition_id = d.id and av.is_active
      where d.key = c.key
   );
  if bad > 0 then
    raise exception 'catalog_without_active_text: % وكيل في الكتالوج ملوش نص فعّال — الزرع هيدّي مساحات جديدة تعليمة ناقصة', bad;
  end if;
end $$;

-- أحدث نص فعّال لكل وكيل، عبر المساحات. `distinct on` مع الترتيب بيدّي صف واحد لكل مفتاح.
update public.agent_catalog c
   set ver = jsonb_set(c.ver, '{source_text}', to_jsonb(v.source_text)),
       updated_at = now()
  from (
    select distinct on (d.key) d.key, av.source_text
      from public.agent_definitions d
      join public.agent_versions av on av.agent_definition_id = d.id and av.is_active
     order by d.key, av.created_at desc, av.version desc
  ) v
 where v.key = c.key
   and c.ver->>'source_text' is distinct from v.source_text;

commit;
