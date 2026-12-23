-- XT Stores — the fourteen fields the owner's own file establishes, written as FACT.
--
-- Source file: docs/brand/xt-stores-fields.md (prepared from memory/entities/businesses/
-- xt-stores.md and the owner's own statements, 28 Nov – 7 Dec 2026). The owner approved the
-- file as-is on 23 Dec 2026 («اتصرف وخد قرار بس يكون صح انت»).
--
-- The seven fields the file lists under "needs the owner" are NOT written: an empty field
-- stays empty and its question comes from brand_brain_field_defs.missing_question.
--
-- Workspace: the one whose project is «ساعة T Ultra» (3e3f76cb…).
-- Rollback: supabase/rollbacks/xt-stores-brand-brain.sql

begin;

insert into brand_brain_fields (workspace_id, project_id, section_key, field_key, item_key, value, tag, source)
select p.workspace_id, p.id, v.section_key, v.field_key, 'default', to_jsonb(v.val::text), v.tag::claim_tag, v.src
from projects p
cross join (values
  ('company','brand_name','XT Stores','FACT','ملف XT Stores · ذاكرة المتجر: xtstores.online + إنستجرام xt.stores · ٢٨ نوفمبر ٢٠٢٦'),
  ('company','country','مصر','FACT','ملف XT Stores · متجر مصري، دفع عند الاستلام، رقم مصري · ٢٨ نوفمبر ٢٠٢٦'),
  ('company','category','ساعات ذكية','FACT','ملف XT Stores · منتج T Ultra (ساعة سمارت) · ٢٨ نوفمبر ٢٠٢٦'),
  ('company','website','https://xtstores.online','FACT','ملف XT Stores · ذاكرة المتجر · ٢٨ نوفمبر ٢٠٢٦'),
  ('company','social','instagram: xt.stores','FACT','ملف XT Stores · ذاكرة المتجر · ٢٨ نوفمبر ٢٠٢٦'),
  ('company','business_model','الدفع عند الاستلام (COD)','FACT','ملف XT Stores · ذاكرة المتجر · ٢٨ نوفمبر ٢٠٢٦'),
  ('company','market_type','B2C','INFERENCE','ملف XT Stores · مبني على: بيبيع للمستهلك النهائي مباشرة من لاندنج، مفيش عملاء تجار'),
  ('products','products','T Ultra ساعة سمارت: ٦٩٩ جنيه للقطعة · ٢ قطعة ١٢٩٩ · ٣ قطع ١٩٤٩ · قبل الخصم ١٣٠٠','FACT','ملف XT Stores · ذاكرة المتجر + قراره على السعر · ٢٩ نوفمبر ٢٠٢٦'),
  ('offers','offers','كوبون SAVE10: خصم ٥٠ جنيه ثابت (بوب-أب بعد ٣٠ ثانية، مرة كل جلسة) + شحن مجاني','FACT','ملف XT Stores · ذاكرة المتجر · ٢٩ نوفمبر ٢٠٢٦'),
  ('offers','bundles','١ / ٢ / ٣ قطع = ٦٩٩ / ١٢٩٩ / ١٩٤٩ جنيه','FACT','ملف XT Stores · ذاكرة المتجر · ٢٩ نوفمبر ٢٠٢٦'),
  ('offers','guarantees','ضمان سنة ضد عيوب الصناعة · استبدال أو استرجاع خلال ١٤ يوم','FACT','ملف XT Stores · ذاكرة المتجر · ٢٨ نوفمبر ٢٠٢٦'),
  ('market','payment_reality','الدفع عند الاستلام (COD)','FACT','ملف XT Stores · ذاكرة المتجر · ٢٨ نوفمبر ٢٠٢٦'),
  ('market','logistics_reality','توصيل ٢–٥ أيام عمل · تكلفة الشحن مش مسجلة','FACT','ملف XT Stores · ذاكرة المتجر؛ قال «مدة التوصيل مظبوطه» · ٢٨ نوفمبر ٢٠٢٦'),
  ('audience','persona','نساء/أمهات ٢٥–٤٥، بيشتروا من إنستجرام، حساسين للسعر، بيدوروا على ساعة شكلها فخم أو هدية','INFERENCE','ملف XT Stores · مبني على: الكريتيفات اللي هو بعتها بتستهدف نساء/أمهات + عرض ٥٠٪ · ٢٠ نوفمبر ٢٠٢٦')
) as v(section_key, field_key, val, tag, src)
where p.product_name = 'ساعة T Ultra' and p.workspace_id::text like '3e3f76cb%'
  and not exists (
    select 1 from brand_brain_fields f
    where f.workspace_id = p.workspace_id and f.project_id = p.id
      and f.section_key = v.section_key and f.field_key = v.field_key and f.item_key = 'default'
  );

commit;
