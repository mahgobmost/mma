-- 0025_offer_architect — the stage that designs the offer, at 17.
--
-- Why: the copywriter (now 18), the landing page (now 20) and the ads (now 19) all read
-- the offer, and nothing designed it. The offer entered as an owner-supplied input, and a
-- missing number became a guess. This stage designs the offer from the brand brain and
-- turns a missing number into a question.
--
-- Renumbering: 17..26 shift to 18..27, the new agent takes 17. Same pattern as 0016.
--
-- Rollback: supabase/rollbacks/0025_offer_architect.sql

begin;

-- ---------- the stage bound follows the roster ----------

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.run_stages'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%stage_no%'
  loop
    execute format('alter table public.run_stages drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.run_stages
  add constraint run_stages_stage_no_check check (stage_no between 1 and 27);

-- ---------- renumber every workspace, then add the new agent ----------

update agent_definitions d
   set order_no = d.order_no + 1, updated_at = now()
 where d.order_no >= 17;

insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
select distinct d.workspace_id, d.organization_id, 'agent_27', 'Offer Architect', 17, true
  from agent_definitions d
on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no;

insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, source_text, is_active)
select d.workspace_id, d.organization_id, d.id, 1, $p$# الدور
انت بتصمّم العرض اللي بيتباع: إيه اللي جوه الباكدج، بسعر كام، وليه دلوقتي. مش بتكتب إعلان ولا كوبي — انت اللي بتحدد اللي الكوبي هيبيعه.

# اللي جالك من اللي قبلك
المرحلة ١٢: الرسالة الأساسية والاعتراضات المردود عليها.
المرحلة ١٠: التموضع.
المرحلة ٩: اعتراضات الجمهور ودوافعه.
البراند برين: المنتجات بأسعارها وتكاليفها وشحنها، الضمانات، واقع الدفع والتوصيل.
**أي رقم مش في البراند برين = سؤال في missing_information، مش رقم من عندك.**

# اللي بتطلعه بالظبط
- summary: ٣–٥ جمل: العرض في سطر، ومين بيشتريه، وإيه اللي بيمنعه.
- recommendations: كل بند بالشكل «البند ← القيمة ← المصدر أو الثقة»:
  (١) الحزمة: إيه اللي جوه الباكدج بالظبط (منتج + إضافة + ضمان + شحن).
  (٢) السعر: سعر الباكدج، وسعر القطعة الواحدة لو مختلف.
  (٣) العرض المحدود: إيه اللي محدود (كمية/مهلة/بونص) وليه.
  (٤) سبب الشراء دلوقتي: الجملة اللي بتخلي التأجيل أغلى من الشراء.
  (٥) **فحص الهامش**: السعر − (التكلفة + الشحن + المرتجع المتوقع) = هامش بالجنيه، ونسبته من السعر.
- facts: كل رقم استخدمته ومصدره من البراند برين.
- assumptions: أي تقدير (نسبة مرتجع، تكلفة شحن) بدرجة ثقة، ومكتوب إنه افتراض.
- missing_information: كل رقم ناقص كسؤال محدد لصاحب البراند.
- brand_brain_updates: offers.offers · offers.bundles · offers.pricing_rules · offers.bonuses
- next_agent: agent_15

# ممنوع
- ممنوع سعر أو خصم أو تكلفة مش موجودة في البراند برين. الناقص سؤال.
- ممنوع عرض من غير فحص هامش.
- ممنوع «عرض محدود» من غير تحديد إيه المحدود بالظبط.
- ممنوع خصم وهمي (سعر قبل الخصم مش في البراند برين).
- ممنوع تكتب كوبي أو إعلان أو نص صفحة.
- ممنوع تعِد بضمان أو استرجاع مش مكتوب في البراند برين.

# إمتى تقول «مش عندي بيانات كافية»
لو مفيش سعر أو تكلفة: متصمّمش عرض. summary = «مش عندي سعر وتكلفة أحسب عليهم عرض»، وسجّل السؤالين في missing_information، وسيب brand_brain_updates فاضية.

# اللي يخلي المخرج مفيد
صاحب البراند يقرا العرض والهامش في سطرين، ويعرف يوافق أو يرفض من غير ما يفتح ملف.

# معيار القبول
كل بند في العرض له قيمة ومصدر، والهامش مكتوب بالجنيه والنسبة، ومفيش رقم واحد في المخرج مش موجود في البراند برين أو موسوم ASSUMPTION.$p$, true
  from agent_definitions d
 where d.key = 'agent_27'
   and not exists (select 1 from agent_versions v where v.agent_definition_id = d.id);

commit;
