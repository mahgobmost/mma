-- 0308 — الوكيل (والتوليد الآلي) مايكتبوش في البراند برين كأنهم صاحب البراند.
--
-- المشكلة (مقيسة على الحي 2027-01-01): `brand_brain_fields` فيها **76 صف**
-- بـ`author='agent'` و`tag='FACT'` — قيمة قالها وكيل واتخزنت كأنها حقيقة مؤكدة،
-- من غير صف اقتراح ومن غير موافقة. أقدمهم 24/12 وأحدثهم النهاردة، يعني نمط شغّال
-- من أسبوع. و`FACT` هي اللي المراحل اللي بعدها بتثق فيها وتبني عليها.
--
-- القاعدة:
--   1) `author in ('agent','ai')` + `tag='FACT'`  ⇒  لازم اقتراح **موافق** بنفس القيمة.
--   2) `author in ('agent','ai')` + `INFERENCE`/`ASSUMPTION`  ⇒  لازم صف اقتراح
--      (pending أو approved) بنفس القيمة.
--   3) `MISSING` يعدّي (مش ادّعاء)، وأي `author` تاني زي ما هو — و`autofill:site`
--      مقصود إنه يفضل مسموح: استخراج من موقع صاحب البراند نفسه بمصدر متسجل.
--
-- **الرفض مش التخفيض.** التخفيض الصامت بيسيب القيمة عايشة كـINFERENCE من غير ما حد
-- يعرف إنها محتاجة موافقة — وده بالظبط اللي خلّى 76 صف يعدّوا من غير ما حد يشوفهم.
--
-- **تبعية على الكود (مهمة):** بعد التطبيق، أي كتابة من وكيل/ai من غير اقتراح هتفشل.
-- الكود لازم يكتب صف `brand_brain_proposals` (pending, tag أقصى INFERENCE) قبل أو
-- مع كتابة الحقل وبنفس القيمة. **الترتيب: الكود الأول، الـtrigger بعده.**
--
-- المطابقة: نفس `workspace_id` + `project_id` + `field` (`section_key.field_key`)
-- + نفس القيمة. مفيش تفريق على `item_key` (الجدول مالوش العمود ده).
--
-- + تحويل **كل** صفوف `author='agent'` و`tag='FACT'` (76 صف في 7 مساحات) لاقتراحات
--   `pending` بنفس القيمة والنسخة، وتخفيضهم لـ`INFERENCE`. + صف `market.seasonality`
--   v20 (ASSUMPTION) اللي اتكتب النهاردة، اقتراح بلا تغيير في الـtag.

begin;

create or replace function public.brand_brain_agent_write_needs_proposal()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_field text;
  v_ok    boolean;
begin
  if coalesce(new.author, '') not in ('agent', 'ai') then
    return new;
  end if;

  v_field := new.section_key || '.' || new.field_key;

  if new.tag = 'FACT' then
    select exists (
      select 1
        from public.brand_brain_proposals p
       where p.workspace_id = new.workspace_id
         and p.project_id   = new.project_id
         and p.field        = v_field
         and p.status       = 'approved'
         and p.decided_by   is not null
         and p.value        is not distinct from new.value
    ) into v_ok;

    if not v_ok then
      raise exception 'brand_brain_agent_fact_needs_approval: % — الوكيل مابيكتبش FACT من غير اقتراح موافق بنفس القيمة', v_field
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.tag in ('INFERENCE', 'ASSUMPTION') then
    select exists (
      select 1
        from public.brand_brain_proposals p
       where p.workspace_id = new.workspace_id
         and p.project_id   = new.project_id
         and p.field        = v_field
         and p.status       in ('pending', 'approved')
         and p.value        is not distinct from new.value
    ) into v_ok;

    if not v_ok then
      raise exception 'brand_brain_agent_write_needs_proposal: % — كتابة الوكيل لازم يسبقها صف اقتراح بنفس القيمة (tag=%)', v_field, new.tag
        using errcode = '42501';
    end if;
  end if;

  return new;
end
$function$;

drop trigger if exists brand_brain_agent_write_needs_proposal on public.brand_brain_fields;
create trigger brand_brain_agent_write_needs_proposal
  before insert or update of tag, value, author on public.brand_brain_fields
  for each row execute function public.brand_brain_agent_write_needs_proposal();

-- (١) كل FACT اتكتبت من وكيل → اقتراح pending بنفس القيمة والنسخة
insert into public.brand_brain_proposals
  (workspace_id, organization_id, project_id, field, value, tag, source, rationale, status, proposed_by, created_by)
select f.workspace_id, f.organization_id, f.project_id,
       f.section_key || '.' || f.field_key,
       f.value,
       'INFERENCE'::claim_tag,
       f.source,
       'تحويل كتابة وكيل v' || f.version || ' — اتكتبت FACT من غير اقتراح ولا موافقة (تدقيق 2027-01-01)',
       'pending'::approval_status,
       'agent',
       f.created_by
  from public.brand_brain_fields f
 where f.author   = 'agent'
   and f.tag      = 'FACT'
   and f.deleted_at is null
   and not exists (
     select 1 from public.brand_brain_proposals p
      where p.project_id = f.project_id
        and p.field      = f.section_key || '.' || f.field_key
        and p.status     = 'pending'
   );

-- (٢) صف النهاردة اللي كان ASSUMPTION — اقتراح بلا تغيير في الـtag
insert into public.brand_brain_proposals
  (workspace_id, organization_id, project_id, field, value, tag, source, rationale, status, proposed_by, created_by)
select f.workspace_id, f.organization_id, f.project_id,
       f.section_key || '.' || f.field_key,
       f.value,
       f.tag,
       f.source,
       'تحويل كتابة وكيل v' || f.version || ' — اتكتبت ASSUMPTION من غير اقتراح ولا موافقة (تدقيق 2027-01-01)',
       'pending'::approval_status,
       'agent',
       f.created_by
  from public.brand_brain_fields f
 where f.workspace_id = '505ca3db-6b39-4dee-a950-c063fcba16d6'
   and f.author   = 'agent'
   and f.section_key = 'market'
   and f.field_key   = 'seasonality'
   and f.version     = 20
   and not exists (
     select 1 from public.brand_brain_proposals p
      where p.project_id = f.project_id
        and p.field      = f.section_key || '.' || f.field_key
        and p.status     = 'pending'
   );

-- (٣) والـFACT تنزل INFERENCE (القيمة والنسخة مايتغيّروش)
update public.brand_brain_fields f
   set tag = 'INFERENCE'
 where f.author   = 'agent'
   and f.tag      = 'FACT'
   and f.deleted_at is null
   and not exists (
     select 1 from public.brand_brain_proposals p
      where p.project_id = f.project_id
        and p.field      = f.section_key || '.' || f.field_key
        and p.value      is not distinct from f.value
        and p.status     = 'approved'
   );

commit;
