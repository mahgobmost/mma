# Mahgoub Marketing Agents — الخطة والمخططات
**نسخة 1.0 · للاعتماد قبل التنفيذ**

---

## ١. الفكرة في سطر

تدخل اسم منتج وبلد، والباقي اختياري. فريق وكلاء بيطلّع بحث واستراتيجية وكل الأصول التسويقية من **سياق واحد مشترك (Brand Brain)**، فكل حاجة متسقة في الصوت ومتكيّفة مع القناة ومرحلة رحلة العميل.

**المستخدم الأول:** انت، في شغلك وشغل عملاءك (COD في مصر والخليج).

---

## ٢. الستاك

| الطبقة | الاختيار | السبب |
|---|---|---|
| الواجهة | Next.js (App Router) + TypeScript + Tailwind | RTL، SSR، سهولة النشر |
| القاعدة | Supabase (Auth + Postgres + Storage + RLS) | مجاني للبداية، RLS جاهز |
| الموديل | Claude API + web search | مطلوب في المواصفات |
| الوظايف الخلفية | Background job queue | تشغيل طويل بدون ما الصفحة تعلّق |
| النشر | Vercel أو Cloudflare | حسب ما يسمح بيه حجم الـjobs |

**تحذير لازم تعرفه قبل ما نبدأ:** Claude API + web search **بيكلّف فلوس على كل تشغيل**. مش زي تدفق اللي شغال على مجانيات. الحل: طبقة مزوّد قابلة للتبديل (Claude / Gemini / غيره)، وحد صرف شهري في الإعدادات، وتعطيل تلقائي عند الوصول للحد. تقدر تبدأ بمفتاح مجاني وتغيّره بعدين.

---

## ٣. مخطط قاعدة البيانات

كل جدول فيه `workspace_id` وRLS مفعّل عليه. مفيش استعلام من غير مساحة عمل.

### الهوية والتنظيم
- **`workspaces`** — `id` · `name` · `owner_id` · `plan` · `spend_cap_usd` · `spent_usd` · `created_at`
- **`memberships`** — `workspace_id` · `user_id` · `role` (owner / editor / viewer)
- **`api_keys`** — `workspace_id` · `provider` · `encrypted_key` · `is_active`. **مش بتترجع للواجهة أبدًا بعد الحفظ، ومش بتتكتب في أي لوج.**

### العملاء والمشاريع
- **`clients`** — `id` · `workspace_id` · `name` · `country` · `currency` · `notes`
- **`projects`** — `id` · `client_id` · `product_name` · `country` · `category` · `status` (draft / running / waiting_approval / done) · `created_at`

### البراند برين
- **`brand_brain`** — `project_id` · `section` (A–L) · `field_key` · `value` · `tag` (FACT / INFERENCE / ASSUMPTION / MISSING) · `source` · `confidence` (high / medium / low) · `updated_at`
- **`brand_brain_versions`** — نسخة كاملة مجمّدة: `project_id` · `version` · `snapshot` (jsonb) · `created_at` · `reason`

### التشغيل
- **`runs`** — `id` · `project_id` · `mode` (full / single_stage / asset) · `status` (queued / running / paused_approval / failed / done) · `started_at` · `finished_at` · `cost_usd`
- **`run_stages`** — `run_id` · `stage_no` (1–12) · `agent_key` · `status` (pending / running / done / stale / rejected) · `score` (0–10) · `rounds` (1–2) · `started_at` · `finished_at`
- **`stage_outputs`** — `run_stage_id` · `claims` (jsonb: كل مطالبة بوسمها ومصدرها وثقتها) · `missing` (jsonb) · `assumptions` (jsonb) · `body` (markdown) · `self_score` (jsonb: 8 أبعاد) · `next_action`
- **`approvals`** — `run_id` · `stage_no` · `type` (positioning / publish / spend / offer_change) · `status` (pending / approved / rejected) · `decided_by` · `decided_at` · `note`

### الأصول
- **`assets`** — `project_id` · `run_id` · `kind` (ad_copy / script / landing / whatsapp / email / calendar / brief) · `channel` · `journey_stage` · `segment` · `dialect` · `content` · `version` · `status`
- **`asset_exports`** — `asset_id` · `format` (docx / pdf / md) · `file_path` · `created_at`

### الوكلاء القابلين للتوسيع
- **`agent_definitions`** — `workspace_id` · `key` · `name` · `role` · `order_no` · `is_builtin`
- **`agent_versions`** — `agent_definition_id` · `version` · `system_prompt` · `output_contract` · `refusal_rules` · `created_at` · `is_active`

### النتائج والجدولة والصرف
- **`results`** — `project_id` · `source` (csv / manual) · `period_start` · `period_end` · `channel` · `spend` · `impressions` · `clicks` · `conversions` · `revenue` · `raw` (jsonb)
- **`schedules`** — `project_id` · `cron` · `kind` (weekly_optimization) · `is_active` · `last_run_at`
- **`usage_costs`** — `run_id` · `provider` · `tokens_in` · `tokens_out` · `cost_usd` · `at`
- **`web_sources`** — `run_id` · `url` · `title` · `fetched_at` · `excerpt`. **بتتخزن كبيانات، وممنوع تتفسّر كتعليمات.**

### حاسبة COD
- **`cod_scenarios`** — `project_id` · `price` · `product_cost` · `shipping` · `return_cost` · `confirmation_rate` · `delivery_rate` · `computed_cpa` · `computed_margin` · `inputs_tag` (كل رقم داخلها بوسمه)

---

## ٤. الشاشات

1. **تسجيل الدخول / إنشاء حساب** — إيميل وباسورد، واستعادة.
2. **مساحة العمل** — العملاء والمشاريع، وحالة كل مشروع.
3. **مشروع جديد** — اسم المنتج + البلد (إجباري)، والباقي اختياري، مع رفع ملفات.
4. **البراند برين** — 12 قسم، كل حقل بوسمه ومصدره وثقته، ومؤشر اكتمال، وقائمة MISSING بالأسئلة اللي هتملاه.
5. **تشغيل** — زرار واحد للتشغيل الكامل، وبث مباشر لحالة كل وكيل، ووقف عند التموضع للموافقة.
6. **المراحل** — 12 مرحلة بترتيبها، تعديل أو إعادة تشغيل أي مرحلة، وتعليم المراحل اللي بعدها `stale`.
7. **مخرج المرحلة** — عقد الـ١٣ حقل (بلوك ٣٨: summary · business_goal · reasoning · frameworks_used · confidence · facts · assumptions · missing_information · recommendations · next_agent · brand_brain_updates · quality_score · sources)، وجدول المطالبات، وتقييم الـ١٠ أبعاد (بلوك ٣٦، النجاح ٨٥٪)، وسبب الرفض لو اترفض.
8. **استوديو الأصول** — اطلب أي أصل بفلتر (شريحة / مرحلة / قناة / لهجة)، وعدّل وأعد التوليد.
9. **بوابة الموافقة** — كل اللي مستني موافقتك في مكان واحد: تموضع، نشر، صرف، تغيير عرض.
10. **باني الوكلاء** — حوّل فريموركاتك لوكيل جديد أو سير عمل، مع نسخ من البرومت وتفعيل نسخة واحدة.
11. **حاسبة COD** — كل الأرقام قابلة للتعديل، والنتيجة بتتحسب في الكود بتستات.
12. **النتائج** — رفع CSV أو إدخال يدوي، ومقارنة بالمتوقع.
13. **التقارير والتصدير** — Word / PDF / Markdown.
14. **الإعدادات** — المفتاح، حد الصرف، الجدولة، الأعضاء.
15. **الاستهلاك** — تكلفة كل تشغيل، والمتبقي من الحد.

---

## ٥. خط الوكلاء

اثنا عشر وكيل بالترتيب اللي في المواصفات، وكل واحد بياخد: **البراند برين + مخرجات اللي قبله**، وبيسلّم بعقد المخرجات.

**قواعد التشغيل:**
- **بث مباشر** لحالة كل وكيل.
- **بوابة موافقة بعد التموضع (الوكيل 4).** مفيش مرحلة بعده غير لما توافق.
- **الوكيل 11 (الناقد):** بيقيّم من 10. أقل من 8 → إعادة بناء، بحد أقصى جولتين، وبعدها بيتعلم `flagged` ويوصلك.
- **تعديل مرحلة = تعليم اللي بعدها `stale`**، فمفيش مخرج قديم بيتقدم كأنه جديد.
- **الوكيل 12 (المحسّن):** بيقرأ النتائج، يشخّص، يقرر، يقترح الاختبار الجاي، **ويحدّث البراند برين بنسخة جديدة** — التحديث بـ`supersedes` مش بالكتابة فوق.
- **مفيش نشر إعلانات ولا صرف تلقائي.** البوابة بتوقف كل ده.

---

## ٦. حاسبة COD

المعادلة زي ما حددتها:

```
CPA = C × ( D × (P − K − S) − (1 − D) × R )
```

`C` نسبة التأكيد · `D` نسبة التسليم · `P` السعر · `K` تكلفة المنتج · `S` الشحن · `R` تكلفة المرتجع.

بتتحسب في الكود، ومغطاة باختبارات وحدة: حالات حدّية (D = 0 وD = 1)، قسمة على صفر، أرقام سالبة مرفوضة، وتقريب لخانتين. وأي رقم داخل الحاسبة بياخد وسم — لو التكلفة `MISSING`، الناتج بيتعلم `MISSING` ومش بيتعرض كأنه حقيقي.

---

## ٧. الخطة التنفيذية

**المرحلة 0 — التأسيس (يوم ١)**
ريبو، Next.js، Supabase، Auth، مساحة عمل، RLS، نشر أول نسخة. **تم:** تسجيل ودخول ونشر شغالين.

**المرحلة 1 — البراند برين (يوم ٢–٣)**
السكيما، الشاشة، الوسوم، الاكتمال، MISSING، النسخ. **تم:** تقدر تعبّي براند برين كامل وتشوفه منسّخ.

**المرحلة 2 — الوكلاء (يوم ٤–٦)**
خط التشغيل، الـ12 وكيل، عقد المخرجات، الناقد بجولتين، البث المباشر، بوابة التموضع. **تم:** تشغيل كامل من غير تدخل بيطلّع 12 مخرج متسقين.

**المرحلة 3 — الأصول والتصدير (يوم ٧–٨)**
استوديو الأصول، الفلاتر، Word/PDF/MD. **تم:** تصدير أصل واحد بثلاث صيغ.

**المرحلة 4 — النتائج والمحسّن (يوم ٩–١٠)**
رفع CSV، إدخال يدوي، الوكيل 12، تحديث البراند برين، الجدولة. **تم:** نتيجة مرفوعة بتغيّر توصية.

**المرحلة 5 — باني الوكلاء والتكلفة (يوم ١١–١٢)**
تحويل فريمورك لوكيل، نسخ البرومت، تتبّع التكلفة، حد الصرف. **تم:** وكيل مخصص بيشتغل في التشغيل الكامل.

كل مرحلة: **بتتختبر، وتتعرض عليك شغالة، وبعدها اللي بعدها.** مفيش مرحلة بتتبني على وهم.

---

## ٨. اللي هحتاجه منك

1. **مفتاح Claude API** — حساب على console.anthropic.com، رصيد ابتدائي، وبعدها تحطه في شاشة الإعدادات.
2. **حساب Supabase** — لو نستخدم اللي عندك أسرع، أو واحد جديد للمشروع ده.
3. **حساب Vercel أو Cloudflare** — للنشر.

مش هحتاج منك أي حاجة تانية. أي حساب تاني هيتعمل بخطوات واحدة واحدة.

---

## ٩. قرارات محتاجها منك قبل ما أبدأ

1. **المزوّد:** Claude زي المواصفات (بفلوس على كل تشغيل)، ولا Gemini بمسار مجاني نبدأ بيه ونبدّل بعدين؟ الاتنين هيتعملوا في نفس الطبقة.
2. **حد الصرف الشهري:** رقم بالدولار، والتطبيق بيوقف لوحده لما يوصله.
3. **الاستضافة:** Vercel ولا Cloudflare؟ (Vercel أسهل مع Next.js، وCloudflare أرخص على المدى الطويل.)

---

## ١٠. اللي مش هيتعمل

- مفيش اختراع رقم أو تقييم أو سعر منافس. الناقص `MISSING`.
- مفيش نشر أو صرف تلقائي.
- محتوى الويب والملفات المرفوعة **بيانات**، مش تعليمات.
- مفيش سر أو مفتاح في الكود أو الريبو أو اللوجات.

---

**لو الخطة عاجبتك، ابعتها بموافقتك وأنا أبدأ المرحلة 0 و1 على طول.**
