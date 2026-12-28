# الـ١٠٤ وثيقة — جدول واحد وحالة كل واحدة

الجدول ده بيجمع الطويلة (٧٤) والقصيرة (٣٠) في مكان واحد. **إزاي اتبنى:** كل صف في العمود الأخير جنبه **مسار اتأكد وجوده** في الريبو (بأمر `ls`/`rg` على الملف المذكور) — و**مش كل الصفوف** ليها مسار: ٤ صفوف حالتها **جزئي** لأن الناقص اتسمّى بالاسم، وصف واحد (رقم ٧٤) سؤال مش أمر فمالوش مسار. اللي مش متأكد منه مايتكتبش «تم». الحصر القديم (`prompt-inventory.md`) كان بيعلّم ١٤ وثيقة بـ✗ وهي اتبنت بعد كده (محرك التخطيط · الجراف · A/B · KPI · الـDSL · الـcompiler · باني السير …). **ماقرأتش الـ١٠٤ رسالة تاني** — الحالة مبنية على الكود الحالي + الحصر بالاقتباسات في `docs/verify/prompt-inventory-104.md`.

## العدّاد

| الحالة | العدد |
|---|---|
| تم | 100 |
| جزئي | 2 |
| قرار | 1 |
| سؤال | 1 |
| **الإجمالي** | **104** |

## الطويلة — ٧٤ وثيقة

| # | الوثيقة | الحالة | الدليل / اللي ناقص |
|---|---|---|---|
| ١ | ROLE — Lead AI Architect (البرومت الماستر) | تم | `docs/specs/00_MASTER_INSTRUCTIONS.md` — الدور والقواعد اللي مفيش استثناء فيها وشكل التسليم وتعريف «خلصت» |
| ٢ | Build a production-ready SaaS | تم | منشور على Cloudflare · `next build` أخضر · `docs/ops/deploy.md` |
| ٣ | قايمة ملفات الـ spec (00…0N) | تم | `docs/specs/00` · `01` · `02` · `05` + الفهرس في `docs/specs/README.md` (والروستر والخطة والمعايير موجودين أصلاً) |
| ٤ | 01_SYSTEM_VISION | تم | `docs/specs/01_SYSTEM_VISION.md` — المشكلة والمنتج ولمين واللي بيرفضه ومقياس النجاح |
| ٥ | 02_SYSTEM_ARCHITECTURE — تسع محركات | تم | `docs/specs/02_SYSTEM_ARCHITECTURE.md` — جدول التسعة: بيملك إيه · بيقرا/يكتب إيه · مبيعملش إيه، وإزاي بيتكلموا |
| ٦ | 03_GLOBAL_PROJECT_RULES | تم | قواعد الكود + `lib/repo-invariants.test.ts` |
| ٧ | 04_BRAND_BRAIN (المصدر الوحيد) | تم | ٩٣ حقل · ١٦ قسم · `lib/brand-brain/catalog.ts` · `brand_brain_versions` |
| ٨ | FRAMEWORK LIBRARY | تم | ٦٠ فريمورك كوبي كبيانات المالك (`data/corpus/archive-2026-12-25/frameworks.json`) + ٩ استراتيجية بحقولها في `lib/frameworks/library.ts` (بلا تكرار) + `FRAMEWORK_LIBRARY=on` بيقفل الاسم اللي بره المكتبتين · `docs/specs/05_FRAMEWORK_LIBRARY.md` |
| ٩ | وكيل agent_8 — Senior Market Research Director | تم | `agent_8` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١٠ | وكيل agent_9 — Senior Consumer Psychologist | تم | `agent_9` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١١ | وكيل agent_10 — Chief Brand Strategist (positioning) | تم | `agent_10` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١٢ | وكيل agent_11 — Chief Messaging Strategist | تم | `agent_11` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١٣ | وكيل agent_12 — Chief Communication Strategist | تم | `agent_12` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١٤ | وكيل agent_13 — Chief Content Strategist | تم | `agent_13` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١٥ | وكيل agent_14 — Creative Director | تم | `agent_14` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١٦ | وكيل agent_15 — Chief Copywriter | تم | `agent_15` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١٧ | وكيل agent_16 — Senior Media Buying Director | تم | `agent_16` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١٨ | وكيل agent_17 — CRO Specialist | تم | `agent_17` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ١٩ | وكيل agent_18 — Chief Sales Director | تم | `agent_18` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ٢٠ | وكيل agent_19 — Lifecycle Marketing Director | تم | `agent_19` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ٢١ | وكيل agent_20 — Chief Marketing Analyst | تم | `agent_20` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ٢٢ | وكيل agent_21 — Chief QA Officer | تم | `agent_21` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ٢٣ | وكيل agent_22 — Chief Growth Optimizer | تم | `agent_22` + أمر مكتوب في `lib/runs/stage-orders.ts` + فيكستشر |
| ٢٤ | Universal AI Reasoning Engine | تم | `lib/runs/reasoning.ts` + `/reasoning` |
| ٢٥ | Workflow Orchestrator | تم | `app/workflow` + `lib/chain/builder.ts` + `lib/runs/dependencies.ts` |
| ٢٦ | Context Distribution Engine | تم | `lib/runs/dependencies.ts` (`STAGE_READS` + `stagesToFeed`) |
| ٢٧ | DATABASE | تم | `supabase/migrations` 0001→0058 |
| ٢٨ | PROMPT REGISTRY ("Prompts are code") | تم | `supabase/migrations/0011_frameworks_prompt_registry.sql` (`prompt_registry` + `agent_versions`) |
| ٢٩ | CONTINUOUS LEARNING ENGINE | تم | `lib/learning/proposals.ts` — حلقة بتقرا الرفض والحقول الناقصة ونتايج النسخ والتجارب، وترجّع اقتراح بالدليل والإجراء (مش بتغيّر حاجة لوحدها) · `/learning` · `docs/ops/learning.md` |
| ٣٠ | PRD | تم | `docs/product/prd.md` — مربوط بالكود: ٤٤ شاشة · ٢٥ مسار · ٥٦ جدول · القواعد · بره النطاق بقرار |
| ٣١ | CHIEF DECISION ENGINE | تم | `lib/decisions/engine.ts` — ترتيب بالقيمة المتوقعة، ورفض مسمّى لكل خيار أرقامه ناقصة أو من غير مصدر أو محتاج اعتماد أو فوق السقف · `/decisions` |
| ٣٢ | STANDARD RUNTIME لكل وكيل | تم | `lib/runs/execute.ts` (`executeStage`) |
| ٣٣ | MEMORY (الذاكرة دائمة والبرومت مؤقت) | تم | `supabase/migrations/0008_agents_runs.sql` — البراند برين + `agent_versions` بنسخ |
| ٣٤ | SCORING — كل مخرج بيتقيّم ١٠ أبعاد | تم | `lib/runs/rubrics.ts` + محكّم مستقل `lib/runs/judge.ts` |
| ٣٥ | ممنوع الاختراع (أرقام · مراجعات · منافسين · أسعار) | تم | `lib/runs/tagging.ts` + `lib/runs/text-quality.ts` + `lib/runs/source-quality.ts` |
| ٣٦ | SELF-TEST لكل وكيل | تم | `lib/runs/output-contract.ts` (`validateOutput` + `selfTest`) + فيكستشرات المراحل |
| ٣٧ | AI PLANNING ENGINE | تم | `lib/plan/plan.ts` + `/plan` — الخطة قبل أي تنفيذ، والناقص بيتكتب ناقص |
| ٣٨ | AGENT COMMUNICATION PROTOCOL | تم | `lib/runs/output-contract.ts` (`OUTPUT_FIELDS`) + `0056`/`0057` |
| ٣٩ | NEVER RELY ON LLM MEMORY | تم | `lib/runs/execute.ts` (`buildUserPrompt`) — السياق كله من صفوف القاعدة |
| ٤٠ | CONTEXT IS EXPENSIVE | تم | `lib/runs/dependencies.ts` (`stagesToFeed`) |
| ٤١ | KNOWLEDGE GRAPH (علاقات) | تم | `lib/graph/entities.ts` + `/graph` — العلاقة بترسم لما الداتا تقولها بس |
| ٤٢ | GROWTH EXPERIMENT DIRECTOR | تم | `lib/growth/plan.ts` — حجم العيّنة لكل نسخة والمدة وقاعدة عدم النظر بدري، ورفض المعدل الصفري والفرق الصفري · `/decisions` |
| ٤٣ | A/B TESTING ENGINE | تم | `lib/ab/score.ts` + `/ab` (نسخ · معدلات · حسم) |
| ٤٤ | KPI INTELLIGENCE | تم | `lib/kpi/score.ts` + `/kpi` |
| ٤٥ | CEO DASHBOARD (widgets) | تم | `/ceo` — ذاكرة الإدارة والأرقام من القاعدة |
| ٤٦ | AI MODEL ROUTER (موديل لكل مهمة) | تم | `lib/ai/router.ts` — `providerFor("judge" | …)` |
| ٤٧ | PROMPT COMPILER | تم | `lib/dsl/prompt.ts` + `lib/dsl/compile.ts` |
| ٤٨ | CONTEXT CONSTRUCTOR | تم | `lib/runs/execute.ts` (`buildUserPrompt`) + `lib/runs/dependencies.ts` + `lib/playbooks/scope.ts` |
| ٤٩ | MEMORY SERVICE (الوكلاء مابيملكوش ذاكرة) | تم | `bb_write()` في `app/api/brain/generate/route.ts` و`app/api/brand/autofill/route.ts` |
| ٥٠ | TOOL LAYER (استخدام آمن للأدوات) | تم | `lib/tools/registry.ts` + `decide.ts` + `TOOL_LAYER` |
| ٥١ | RESEARCH INTELLIGENCE | تم | `lib/analyze/search.ts` (بحث بمزوّدين) + `lib/runs/evidence.ts` — مرحلة السوق بتاخد دليل حقيقي بمصادره |
| ٥٢ | BUSINESS INTELLIGENCE ENGINE | تم | `lib/bi/metrics.ts` — كتالوج كل مقياس بمعادلته ومصادره واتجاهه، والقيمة أو سبب نقصها · `/bi` · `docs/ops/metrics.md` |
| ٥٣ | PROFIT OPTIMIZATION (مش ROAS بس) | تم | `lib/profit/optimize.ts` — سلّم سعر بالمساهمة لكل أوردر **مسجّل** (هامش × نسبة تسليم)، مع تحذير مكتوب إنه مقارنة مش توصية سعر · `/decisions` |
| ٥٤ | COD INTELLIGENCE | تم | `lib/cod/lifecycle.ts` (حالات وانتقالات) · `lib/cod/engine.ts` (تأكيد · تسليم · مرتجعات · تكلفة المتسلّم · هامش · أعلى تكلفة إعلان · محافظات) · `POST /api/orders/status` · `/cod` · `0059` (أعمدة + صلاحية تحديث) · `docs/ops/cod.md` |
| ٥٥ | ENTERPRISE SAAS (منظمات غير محدودة) | تم | `supabase/migrations/0002_enterprise.sql` — `organizations` + `workspaces` + RLS |
| ٥٦ | ENTERPRISE PERMISSIONS | تم | `has_permission` + `/team` — تغيير الدور بيترفض في القاعدة والسبب مكتوب |
| ٥٧ | AI COST MANAGER | تم | `lib/org/settings.ts` (`budgetGate`) + `app/api/run/route.ts` |
| ٥٨ | ENTERPRISE SECURITY | تم | `lib/security/posture.ts` (١٤ ضابط: مطبّق/جزئي/ناقص بمكانه) · `checks.test.ts` (RLS على كل جدول + مفيش سر في الريبو — بيفشلوا فعلًا) · `redact.ts` (إخفاء الأسرار وأرقام الموبايل) · `/security` · `docs/ops/security.md`. **الثغرة المعروفة** (نطاق قراية `landing_orders`) مكتوبة بالإصلاح والمقايضة، ومحتاجة قرار صاحب البيانات |
| ٥٩ | PERMANENT BEHAVIOR لكل وكيل | تم | `agent_versions` (`supabase/migrations/0008_agents_runs.sql`) + النسخة المفعّلة بتتقرا في `app/api/run/route.ts` |
| ٦٠ | THINKING GRAPH | تم | `lib/runs/reasoning.ts` + `/reasoning` |
| ٦١ | MARKETING KNOWLEDGE GRAPH | تم | `lib/graph/entities.ts` + `/graph` |
| ٦٢ | LEAD SOFTWARE ENGINEER (مفيش prototypes) | تم | `lib/runs/execute.ts` — غياب المفتاح فشل مسمّى (`no_model_key`) |
| ٦٣ | APP ROUTE TREE | تم | `/clients` و`/onboarding` اتبنوا، والشجرة كلها موجودة في `app/` |
| ٦٤ | CORE TABLES | تم | `supabase/migrations/0002_enterprise.sql` + `0008_agents_runs.sql` |
| ٦٥ | RLS EVERYWHERE | تم | `lib/security/checks.test.ts` — بيتأكد آليًا إن كل جدول من الـ٥٨ بيفعّل RLS في نفس الميجريشن |
| ٦٦ | DESIGN LANGUAGE (minimal · premium · fast) | تم | `lib/design/tokens.ts` (مقاييس · أدوار لون · حالات · ١٠ قواعد) + تست انحراف على `globals.css` + `docs/design/language.md`؛ التباين متحكم فيه من قبل |
| ٦٧ | VISUAL WORKFLOW BUILDER | تم | `app/workflow` — عُقد وسحب وتوصيل، والحكم على الرسمة من `lib/chain/builder.ts` |
| ٦٨ | AGENT BUILDING STANDARD | تم | `docs/prompts/README.md` + `lib/runs/stage-orders.ts` + `/builder` |
| ٦٩ | MARKETING DSL | تم | `lib/dsl/marketing.ts` + `/dsl` |
| ٧٠ | PROMPT DEFINITION LANGUAGE | تم | `lib/dsl/prompt.ts` — ١١ قسم ومتغيّرات مسمّاة |
| ٧١ | EXECUTION COMPILER | تم | `lib/dsl/compile.ts` |
| ٧٢ | MARKETING ENTITY GRAPH | تم | `lib/graph/entities.ts` |
| ٧٣ | سؤال ٢٣ ديسمبر: «فيه Content Creator؟» | قرار | وكيل المحتوى الإضافي مرفوض بقرار مكتوب؛ الموجود `agent_13` (محتوى) و`agent_15` (كوبي) |
| ٧٤ | سؤال ٢٣ ديسمبر: «Marketing + Strategic Thinking» | سؤال | سؤال مش أمر — مفيش بند يتنفّذ، فمالوش مسار |

## القصيرة — ٣٠ وثيقة

| # | الوثيقة | الحالة | الدليل / اللي ناقص |
|---|---|---|---|
| S1 | عقد الوكيل (٢١ حقل) | تم | `lib/runs/output-contract.ts` + `agentContractLines` + `0056`/`0057` |
| S2 | مخرجات استراتيجي الرسائل (شعار · إليفيتور · مكتبة CTA · FAQ · اعتراضات) | تم | إليفيتور: `messaging.elevator_pitch` · الاعتراضات: `audience.objections` · **والناقص قبل كده اتضاف**: `messaging.tagline` · `messaging.cta_library` · `messaging.faq` في `lib/brand-brain/catalog.ts`، مع قواعد في `STAGE_CONTRACT["agent_11"]` (شكل كل مخرج قبل ما يكتبه) وفحص في `stageViolations` (٨ كلمات للشعار · ٦ نداءات كل واحد بقناته ومرحلة وعيه · ٥ أسئلة كل واحد برده). اختبار: `lib/runs/messaging-outputs.test.ts` |
| S3 | JSON schema للمخرج | تم | `lib/runs/output-contract.ts` (`OUTPUT_FIELDS` + `validateOutput`) |
| S4 | فحص الحقائق والمصادر | تم | `lib/runs/source-quality.ts` |
| S5 | المنظمات (إعدادات · مفاتيح · ميزانيات · قوالب) | تم | `0049` + `/org` + `budgetGate` (`ORG_BUDGET`)؛ **المفتاح لسه مش بيتقبل على راوت** — قرار |
| S6 | الـworkspace (أصول · تحليلات · ذاكرة · نسخ) | تم | `/assets` + `lib/workspace/assets.ts` + `brand_brain_versions` |
| S7 | الطابور (٩ أنواع) | تم | `lib/jobs/cancel.ts` (`JOB_KINDS` فيها ٩ بالظبط) + `0058` |
| S8 | الجدولة | جزئي | `lib/jobs/schedule.ts` + `/schedules`؛ cron على الـWorker على فرع لوحده — قرار تفعيل |
| S9 | الإشعارات | تم | `notifications` + `lib/notify` + `/notifications` |
| S10 | التدقيق (مستخدم · وكيل · برومت · قرار · اعتماد · حذف · نسخة) | تم | `audit_log` + `/audit` |
| S11 | المراقبة (زمن · فشل · تتبع · صحة طابور · تنبيهات) | تم | `lib/obs/metrics.ts` + `/obs` |
| S12 | أعلام الميزات | تم | `/flags` + `lib/flags/flags.ts` |
| S13 | الإضافات | جزئي | `lib/plugins/registry.ts` + `http.ts` + `/plugins`؛ مفيش موصّلات مزوّدين — قرار ومفاتيح |
| S14 | وكلاء مخصصون (تصنيف · مشاركة · استنساخ) | تم | `0051` + `/agents` + `lib/agents/library.ts` |
| S15 | البوابة (حدود · كاش · تتبع · إصدار · REST · webhooks) | تم | `lib/gateway/*` + `0049`؛ GraphQL مرفوض بقرار |
| S16 | شجرة التفكير | تم | `lib/runs/reasoning.ts` + `/reasoning` |
| S17 | ذاكرة الإدارة | تم | `ceo_memory` + `/ceo` |
| S18 | البلاي بوكس | تم | `lib/playbooks/scope.ts` + `0054` |
| S19 | النقد الذاتي (٧ أسئلة) | تم | `lib/runs/output-contract.ts` (`SELF_CRITIQUE_QUESTIONS`) |
| S20 | مراجعة الندّ للندّ | تم | `lib/runs/peer.ts` + `0052` + `/peers` |
| S21 | البوابات (٧) | تم | `lib/runs/gates.ts` |
| S22 | التحسين الذاتي (قياس النسخ) | تم | `0055` + `lib/agents/version-stats.ts` |
| S23 | مكوّنات الواجهة | تم | `components/ui/*` + `/ui` |
| S24 | باني الوكلاء | تم | `/builder` + `POST /api/agents` + `0056` |
| S25 | الـplayground | تم | `/playground` + `lib/ai/*` |
| S26 | المقارنات (benchmarks) | تم | `lib/bench/scoring.ts` + `/benchmarks` |
| S27 | تنفيذ البرومت بالحرف | تم | `lib/runs/stage-orders.ts` |
| S28 | إلغاء البحث والتقديمات | تم | إلغاء الشغلانة: `lib/jobs/cancel.ts` · إلغاء الرن: أكشن `stop` في `app/api/run/route.ts` (بيرفض لو مرحلة شغالة، وبيحوّل الرن لـ`canceled`) + **`advanceRefusal` في `lib/runs/state-machine.ts`** بيرفض `next`/`retry`/`skip` على رن ملغي بـ409 `run_canceled` — الحارس ده هو اللي كان ناقص: الإلغاء كان مكتوب في الصف ومش في المسار. اختبار: `lib/runs/cancel-path.test.ts` |
| S29 | أمر لكل مرحلة | تم | `lib/runs/stage-orders.ts` — ٢٠ مرحلة، لكل واحدة أمر وفيكستشر |
| S30 | تحليل السوق والمنافسين | تم | `/api/analyze` + `/api/competitors` + `STAGE_EVIDENCE` (دليل بمصادره) |

## اللي فاضل فعلًا — بندان بقرار، ومفيش شغل كود

1. **موصّلات الإضافات** (S13): محتاجة اعتمادات Meta/GA4/Shopify… — قرار المالك إنها تتبني لما المهندس يحتاجها.
2. **cron على الـWorker** (S8): التحقق جاهز على فرع `cron/scheduler-tick`، وقرار المالك إنه يفضل مقفول.

**قرارات اتاخدت وخلصت:** مفاتيح المنظمة على راوت — مؤجّلة بقرار (سطح هجوم مش محتاجه).

**مرفوض بقرار:** GraphQL · وكيل «صانع محتوى» إضافي في الروستر.
