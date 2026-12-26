# PRD — Mahgoub Marketing Agents

**النسخة:** مطابقة للكود على `main` عند `9ca7b8c` (ميجريشنات `0001`→`0061`، **٥٧** جدول، **٥٣** شاشة، **٢٤** مجموعة مسارات API في ٣٤ ملف راوت).
**مبدأ المستند:** كل بند هنا مربوط بحاجة موجودة في الريبو أو مرفوض بسبب مكتوب. مفيش وصف لطموح مش متبني، ومفيش رقم من غير مصدره.

---

## ١. المشكلة

صاحب متجر بيدفع عند الاستلام مشكلته مش «محتاج كوبي أحسن». مشكلته إن كل رقم بيتقاله مش مبني على حاجة: تكلفة الأوردر المتسلّم مش معروفة، نسبة التسليم مش مقاسة، والكوبي اللي بيتكتب مبني على تخمين اسمه خبرة. النتيجة إن القرارات بتتاخد على إحساس، والفلوس بتتصرف على إعلان ناجح شكله وخاسر حسابه.

المنتج ده بيبني **طبقة تشغيل تسويقي** فيها مصدر واحد للمعلومة (البراند برين)، وسلسلة وكلاء بتكتب منه ومبتخترعش، وكل رقم فيها إما متقاس من صف موجود أو مكتوب جنبه إنه ناقص.

## ٢. مين بيستخدمه

| الدور | إيه اللي بيعمله في المنتج | الدليل في الكود |
|---|---|---|
| صاحب البزنس (owner) | بيملا البراند برين، بيشغّل السلسلة، بيوافق على اللي بيتنشر أو بيتصرف عليه، بيقرا الأرقام | `memberships.role='owner'` · `has_permission` · `lib/runs/gates.ts` |
| مدير المنظمة (`org.manage`) | إعدادات المنظمة · المفاتيح · الميزانية · القوالب | `/org` · `organization_settings` · `organization_api_keys` |
| مدير الفريق (`users.manage`) | مين في الفريق وإيه صلاحيته | `/team` · `roles` · `role_permissions` |
| صاحب المتجر اللي بيستقبل الأوردرات | بيشوف الأوردرات ويحرّك حالتها | `/dashboard` · `/cod` · `POST /api/orders/status` |
| وكلاء المنصة (٢٠ وكيل) | بيكتبوا المراحل: سوق · تموضع · رسائل · كوبي · ميديا · CRO · عرض … | `agent_definitions` · `lib/runs/stage-orders.ts` |

## ٣. الوظايف الأساسية (Jobs)

1. **افهم السوق والجمهور قبل ما تكتب حرف** — مرحلة ٨ (بحث سوق) و٩ (سيكولوجية جمهور) بمصادر حقيقية، والدليل من برّه البوت لما يتفتح (`STAGE_EVIDENCE`).
2. **اكتب من البراند برين مش من الذاكرة** — كل مرحلة بتاخد حقول البراند برين اللي أمرها بيسمّيها بس (`stagesToFeed`)، والبرومت مش بيحمل ذاكرة.
3. **مخرج ينفع يتحكم فيه** — كل مخرج JSON بعقد ثابت (٢١ حقل)، وكل جملة بوسم `FACT`/`INFERENCE`/`ASSUMPTION`، والفحص بيرفض اللي مش موسوم.
4. **قرار متوقف على إنسان** — بوابات الاعتماد بتوقف التنفيذ عند التموضع والعرض والسعر والنشر وإطلاق الحملة وزيادة الميزانية وتغيير البراند.
5. **أرقام دفع عند الاستلام مقاسة** — نسبة التأكيد والتسليم والمرتجعات، تكلفة الأوردر المتسلّم، وأعلى تكلفة إعلان للأوردر (هامش × تسليم).
6. **أوردر بيتحرك** — أوردر بيتسجل من صفحة اللاندنج، وحالته بتتغير بمسار واحد بقواعد مكتوبة (`lib/cod/lifecycle.ts`)، وكل حركة بتسجّل وقتها.
7. **كل حاجة ليها أثر** — كل نداء موديل وكل قرار أداة وكل تغيير حالة في `stage_calls` · `audit_log` · `tool_decisions`.
8. **النشر مش تلقائي** — اللاندنج بيتولد، بس اللي بيوصل للعميل بيتقرر بعد اعتماد.

## ٤. الشاشات (٥٣)

| المجموعة | الشاشات |
|---|---|
| المدخل | `/login` · `/signup` · `/onboarding` |
| الشغل اليومي | `/dashboard` (المشاريع) · `/project` · `/brand` · `/ask` · `/plan` · `/run` · `/outputs` · `/approvals` |
| الأوردرات | `/orders` · `/orders/[id]` · `/orders/new` · `/cod` |
| الإنتاج | `/chain` · `/copy` · `/landing` · `/studio` · `/assets` · `/campaign` · `/company` · `/clients` |
| الأرقام | `/ceo` · `/bi` · `/kpi` · `/ab` · `/experiments` · `/report` · `/graph` · `/decisions` |
| النظام | `/agents` · `/builder` · `/playground` · `/benchmarks` · `/workflow` · `/dsl` · `/reasoning` · `/queue` · `/schedules` · `/plugins` · `/flags` · `/obs` · `/audit` · `/notifications` · `/settings` · `/org` · `/team` · `/ui` · `/security` · `/learning` |
| عام | `/` · `/l/[slug]` (اللاندنج المنشورة) |

## ٥. المسارات (٢٤ مجموعة · ٣٤ ملف راوت)

`agents` · `analyze` · `benchmark` · `brain` · `brand` · `campaign` · `chain` · `competitors` · `copy` · `jobs` · `landing` · `layers` · `library` · `model` · `orders` · `playground` · `plugins` · `products` · `report` · `run` · `schedules` · `search` · `social` · `version`

كلها بتشتغل بتوكن المستخدم وRLS — مفيش مسار بيستخدم مفتاح خدمة، ما عدا شغلانة `export` اللي بتكتب في بَكِت خاص لما `EXPORT_ENABLED=on` وبتحتاج `SUPABASE_SERVICE_KEY` من البيئة.

## ٦. الموديل

٥٧ جدول في ٦١ ميجريشن. المحاور:

- **المنظمة والفريق:** `organizations` · `workspaces` · `memberships` · `roles` · `permissions` · `role_permissions` · `org_members` · `organization_settings` · `organization_api_keys` · `organization_flags`
- **المعرفة:** `brand_brain_sections` · `brand_brain_fields` · `brand_brain_field_defs` · `brand_brain_versions` · `brand_brain_proposals` · `brand_brain_conflicts` · `frameworks` · `vocab_values` · `ceo_memory` · `playbooks`
- **التشغيل:** `runs` · `run_stages` · `stage_outputs` · `stage_calls` · `agent_definitions` · `agent_versions` · `prompt_registry` · `prompt_runs` · `approvals` · `peer_reviews` · `project_plans`
- **المخرجات:** `copy_drafts` · `landing_pages` · `landing_templates` · `landing_orders` · `project_assets` · `project_files` · `layer_runs` · `chain_runs` · `hook_library` · `hook_templates`
- **القياس:** `experiments` · `experiment_variants` · `benchmark_cases` · `benchmark_runs` · `jobs` · `schedules` · `notifications` · `audit_log` · `settings` · `feature_flags` · `plugins` · `plugin_runs` · `workflows` · `clients` · `products` · `projects`

## ٧. القواعد اللي المنتج مش بيتنازل عنها

1. **مفيش اختراع بيانات.** رقم أو ادعاء من غير مصدر بيروح `missing_information`، والفحوصات (`tagging` · `text-quality` · `source-quality`) بترفض غيره.
2. **البراند برين هو المصدر الوحيد.** الوكيل بيقرا منه ومبيكتبش فيه غير عبر اقتراح بيتفلتر على الكتالوج (`bb_write`).
3. **البرومت مش بيتعدّل بالكود.** نص الوكيل بيتقرا من `agent_versions` بالحرف.
4. **كل ميزة جديدة مقفولة افتراضيًا** وبتتسمّى في `docs/ops/settings.md`، ومن غير إعدادها السلوك زي ما كان.
5. **الاعتماد قبل الصرف والنشر.** البوابات السبعة في `lib/runs/gates.ts`.
6. **الفشل بيسمّي نفسه.** كل رفض بيرجّع كود ورسالة، ومنها: `no_model_key` · `org_budget_exceeded` · `illegal_transition` · `status_changed_elsewhere` · `plugin_not_connected`.
7. **مفيش مفاتيح في الكود.** كل الأسرار من البيئة بالاسم.

## ٨. بره النطاق (بقرار)

- **موصّلات مزوّدين محدّدين** (Meta · GA4 · Shopify · Salla · Zid …): محتاجة اعتمادات، والمزوّد بيتوصل بإعداداته لما يحتاجه المهندس. الشاشة بتقول «مسجّل ومش موصول» ومبتدّعيش غير كده.
- **cron على الـWorker:** التحقق جاهز على فرع لوحده (`lib/gateway/cron-auth.ts`)، والتفعيل مقفول بقرار.
- **مفاتيح المنظمة على راوت:** بتتصدر وبتتخزّن بالبصمة، ومفيش راوت بيقبلها — مؤجّل بقرار لأن السطح الأمني مش محتاجه في النسخة اللي هتتباع.
- **GraphQL:** مرفوض بقرار — طبقة تانية فوق نفس الـREST بلا عميل محتاجها.
- **وكيل «صانع محتوى» إضافي:** الروستر الحالي فيه `agent_13` (محتوى) و`agent_15` (كوبي)، والزيادة مرفوضة بقرار.

## ٩. إزاي بنعرف إنه شغال

| المقياس | من فين | الحالة |
|---|---|---|
| نسبة التسليم · التأكيد · المرتجعات | `/cod` · `lib/cod/engine.ts` | متقاس من صفوف الأوردرات |
| تكلفة الأوردر المتسلّم · أعلى تكلفة إعلان | `/cod` · نفس الملف | متقاس لو البراند برين فيه تكلفة وشحن؛ غير كده مكتوب الناقص |
| هامش الأوردر · الإيراد المحصّل | `/bi` · `lib/bi/metrics.ts` | متقاس |
| تكرار الشراء | `/bi` (بحسب رقم الموبايل) | متقاس |
| ظهور · نقرات · CTR · LTV | `/bi` | **مش مقاس** — مفيش جدول ظهور/نقرات، والعميل مش متتبّع على مدى تاريخه |
| صحة النظام (مراحل · نداءات · زمن) | `/kpi` · `/obs` | متقاس |

## ١٠. التحقق

`tsc --noEmit` صفر أخطاء · `vitest` كامل أخضر · `next build` ناجح · سموك الراوتس (`scripts/smoke-routes.mjs`) · `docs/verify/branch-checklist.md` لكل شاشة جديدة، و`docs/verify/coverage-104.md` لحالة كل وثيقة من وثايق المالك.
