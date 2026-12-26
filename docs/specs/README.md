# وثائق المواصفات: النص الأصلي، ومكان كل وثيقة في الكود

المالك بعت **١٠٤ وثيقة** في شات التطبيق يوم ٢٢ ديسمبر ٢٠٢٦ (٢١:٥٨–٢٣:٣٧) ووصّى إنها تتنفّذ بالترتيب
ومن غير افتكاسات. النص الكامل بالحرف في `owner-spec-2026-12-22.md`. الجردين القديمين
(`docs/verify/prompt-inventory.md` و`-104.md`) بيعدّوا الوثائق، والجرد ده بيربط كل واحدة بمكانها.

## المجموعة المرقّمة (اتكتبت في `docs/specs/`)

| الملف | فيه إيه |
|---|---|
| `00_MASTER_INSTRUCTIONS.md` | التعليمات الماستر: القواعد اللي مفيش استثناء فيها، شكل التسليم، تعريف «خلصت» |
| `01_SYSTEM_VISION.md` | المشكلة · المنتج · لمين · اللي بيرفضه · إزاي نعرف إنه نجح |
| `02_SYSTEM_ARCHITECTURE.md` | التسع محركات: كل واحد بيملك إيه، بيقرا/يكتب إيه، ومبيعملش إيه |
| `05_FRAMEWORK_LIBRARY.md` | ٦٠ فريمورك كوبي كبيانات + ٩ استراتيجية في الكود، والتوصيل بالمراحل والفلاج |
| `roster-23.md` | نص الروستر بالحرف (٢٣ وكيل) |
| `stage-rubrics.md` | معايير تقييم كل مرحلة |
| `plan.md` | خطة التنفيذ الأصلية |
| `owner-spec-2026-12-22.md` | الـ١٠٤ وثيقة بالحرف |

## المستندات المرقّمة اللي المالك حددها

| الملف اللي طلبه | مكانه في الكود | الحالة |
|---|---|---|
| `00_MASTER_INSTRUCTIONS` | `lib/runs/execute.ts` (`contractInstruction`) + `lib/runs/stage-orders.ts` | منفّذ: العقد والقواعد في كل مرحلة |
| `01_SYSTEM_VISION` | `README.md` + `lib/chain/workflow.ts` | منفّذ كنص وكتسلسل ٩ مراحل |
| `02_SYSTEM_ARCHITECTURE` (٩ محركات) | `lib/runs` · `lib/brain` · `lib/ai` · `lib/dsl` · `lib/jobs` · `lib/gateway` · `lib/obs` | ٧ من ٩ كوحدات مستقلة |
| `03_DATABASE_SCHEMA` | `supabase/migrations` (٥١ ميجريشن) | منفّذ |
| `04_BRAND_BRAIN_SPEC` | `lib/brand-brain/catalog.ts` (٩٣ حقل · ١٦ قسم) + `bb_write()` | منفّذ |
| `05_FRAMEWORK_LIBRARY` | `lib/skills/data/frameworks.json` + `lib/runs/rubrics.ts` | جزئي: المكتبة موجودة كبيانات، والاختيار بسبب لسه مش إلزامي في كل مرحلة |
| `06_AGENT_CONTRACTS` | `lib/runs/output-contract.ts` + `stage-orders.ts` | منفّذ: ١٣ حقل + ٧ أسئلة تقييم ذاتي (اختيارية) |
| `07_WORKFLOW` | `lib/runs/dependencies.ts` + `lib/chain/builder.ts` + `lib/runs/workflow-order.ts` | منفّذ: الترتيب من الروستر، وسير عمل بصري بيتحقق قبل التشغيل |

## الوثائق التانية (المحركات والقواعد)

| الموضوع | المكان | الحالة |
|---|---|---|
| محرك التخطيط | `lib/plan/plan.ts` + `/plan` | منفّذ |
| جراف المعرفة والكيانات | `lib/graph/entities.ts` + `/graph` | منفّذ للعلاقات اللي البيانات بتدعمها، والباقي بيتقال كفراغ |
| شجرة التفكير والقرار | `lib/runs/reasoning.ts` + `/reasoning` | منفّذ |
| داشبورد CEO | `lib/dashboard/ceo.ts` + `/ceo` | منفّذ |
| لغة التسويق · PDL · المُصرِّف | `lib/dsl/*` + `/dsl` | منفّذ |
| المراقبة والتنبيهات | `lib/obs/metrics.ts` + `/obs` | منفّذ |
| التدقيق (برومت · حذف · نسخة) | `lib/audit/events.ts` + `/api/agents` | منفّذ للأحداث اللي بتتكتب من الراوتس |
| الأعلام | `lib/flags/flags.ts` + `/flags` | منفّذ، ومفيش علم مقروء في الكود لسه (بيتعرض كذلك) |
| إعدادات المنظمة والمفاتيح والميزانية | `lib/org/settings.ts` + `0049` + `/org` | منفّذ: المفتاح بيتخزن هاش |
| الأصول بنسخ · التحليلات · الذاكرة | `lib/workspace/assets.ts` + `0050` + `/assets` | منفّذ |
| الطابور والإلغاء | `lib/jobs/*` + `/queue` | منفّذ، والهاندلرات لسه نوع واحد (`report`) |
| المجدول | `/schedules` | منفّذ كشاشة، والكرون مؤجل بقرار المالك |
| بوابات الموافقة | `lib/runs/gates.ts` | منفّذ كبيانات، والافتراضي بوابة التموضع زي ما كانت |
| مراجعة ندّ لندّ | `lib/runs/peer.ts` | منفّذ كحساب، والتوصيل في التشغيل جاي |
| قياس تحسّن النسخ | `lib/agents/versions.ts` | منفّذ كحساب |
| مكتبة الوكلاء (تصنيف · نسخ · مشاركة) | `lib/agents/library.ts` + `0051` + `/agents` | منفّذ |
| البوابة (حدود · نسخ API · webhooks) | `lib/gateway/*` + `middleware.ts` | منفّذ، والـguard مقفول لحد ما الـsmoke يعدي |

## اللي لسه

راجع آخر قسم في `docs/verify/prompt-inventory-104.md` للبنود القديمة، والباقي الفعلي بعد الشغل ده:
هاندلرات الطابور لكل نوع · ربط المراجعة ندّ لندّ في محرك التشغيل · قياس النسخ على مخرجات حقيقية ·
اختيار الفريمورك بسبب إلزامي · إضافات ٢٥ ديسمبر (التوليد العمودي · تحليل داتا الداشبورد · سقف الكوبيز).

## إزاي تتحقق

- `npx vitest run lib` — كل وحدة ليها تستات على قواعدها.
- الشاشات: `/plan` · `/ceo` · `/reasoning` · `/workflow` · `/dsl` · `/ui` · `/queue` · `/org` · `/assets` · `/schedules` · `/flags` · `/obs` · `/agents`.
- `node scripts/smoke-routes.mjs --record` قبل تفعيل `GATEWAY_GUARD=on`، وبعدها نفس الأمر لازم يطلع صفر فروق.
