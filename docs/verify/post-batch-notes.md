# بعد الدفعة — إيه اللي بره الباتش اللي اتبعت، وفين

الباتش اللي اتبعت للمهندس هو `spec/plan-engine` عند `2906f06` (٥٧ كوميت). الفرع ده واقف زي ما هو، **مش بيتغيّر** لحد ما المهندس يخلص. أي شغل بعد كده في فرع لوحده.

| الفرع | فيه إيه | بيلمس ملفات الباتش؟ | إمتى يتطبّق |
|---|---|---|---|
| `spec/plan-engine` @ `2906f06` | الباتش المتبعت (٥٧ كوميت) | — | دلوقتي |
| `post-batch/invariants` | `lib/repo-invariants.test.ts` — تستات على الريبو نفسه: الميجريشنات من غير فجوات · كل مسار في السموك ليه ملف · كل مرحلة ليها أمر · مفيش حد بره الفولدرات المحمية بيستورد كودها · كل صفحة ليها default export | **ملف جديد بس** | بعد ما الباتش يتطبّق |
| `queue/handler-gate` | `kindProblem` بيقول إن هاندلر `optimization` موجود بس مقفول (`QUEUE_HANDLERS=on`) بدل ما يبان سليم | أيوه — `lib/jobs/cancel.ts` + تستّه | كإصلاح فوق الباتش |
| `cron/scheduler-tick` | تحقق الـcron (`lib/gateway/cron-auth.ts` + ٧ تستات) + `docs/ops/cron.md` بخطوات التفعيل والرجوع | **ملفات جديدة بس** | لما الـcron يتقرر |
| `export/storage` @ `80b4460` | شغلانة `export` بتكتب سنابشوت في بَكِت `exports` وترجّع لينك موقّع ساعة + `0058` | ملفات جديدة + سطرين في `app/api/jobs/tick/route.ts` | بعد `plugins/http` |
| `spec-set-frameworks` @ HEAD | مجموعة `docs/specs/00` · `01` · `02` · `05` + طبقة مكتبة الفريموركات (`lib/frameworks/library.ts` فوق بيانات المالك) + `FRAMEWORK_LIBRARY` | ملفات جديدة + سطر في `lib/runs/framework-choice.ts` و`execute.ts` وسطرين في `docs/specs/README.md` | بعد `orders-scope-decisions` |
| `orders-scope-decisions` @ `d4f09f2` | `0061` (حصر أوردرات اللاندنج على الـworkspace + عدادات التشغيل) + ترتيب الأوردر الجديد بالـworkspace في `app/api/landing/order/route.ts` + `lib/decisions` · `lib/growth` · `lib/profit` + `/decisions` | تعديل ملفين موجودين (`app/api/landing/order/route.ts` · `lib/security/posture.ts`) + ملفات جديدة | بعد `security-learning` |
| `security-learning` @ `4a30d79` | الأمان (`lib/security/*` + `/security` + `docs/ops/security.md`) · حلقة التعلّم (`lib/learning/proposals.ts` + `/learning` + `docs/ops/learning.md`) | ملفات جديدة + سطرين في `components/shell.tsx` + حالة فاضية/تحميل في `/cod` و`/bi` | بعد `cod-bi-prd-design` |
| `cod-bi-prd-design` @ `43378b0` | محرك الدفع عند الاستلام (`lib/cod/*` + `/cod` + `POST /api/orders/status` + `0059` + rollback) · كتالوج المقاييس (`lib/bi/metrics.ts` + `/bi`) · `docs/product/prd.md` · لغة التصميم (`lib/design/tokens.ts` + تست + `docs/design/language.md`) | ملفات جديدة + سطرين في `components/shell.tsx` + إضافة ٠٠٥٨/٠٠٥٩ في `docs/migrations/0046-0057.md` | بعد `evidence/market` |
| `evidence/market` @ `841586c` | دليل مرحلة السوق (`STAGE_EVIDENCE`) + سقف ميزانية المنظمة بيمنع فعلًا (`ORG_BUDGET`) + جدول الـ١٠٤ (`docs/verify/coverage-104.md`) | ملفات جديدة + سطرين في `app/api/run/route.ts` + سطر في `lib/runs/execute.ts` | بعد `export/storage` |

## قاعدة الإصلاح

لو المهندس رجّع فشل في `lint` أو `test`، الإصلاح بيتبعت **كباتش إصلاح بس** (`git format-patch` من الكوميتات الجديدة)، مش تراكمي جديد، عشان يتطبّق فوق اللي اتعمل.

## حاجات متعمّدة إنها مش موجودة

- **موصّلات البلاگنز** (Meta · GA4 · Shopify · Salla · Zid · …): محتاجة اعتمادات ومزوّدين. الشاشة بتقول إنها مسجّلة ومش موصولة، ومبتدّعيش غير كده.
- **`export` كشغلانة طابور**: محتاج مكان تخزين يختاره المالك. النوع مكتوب في `JOB_KINDS` بسببه.
- **GraphQL**: مرفوض بقرار مكتوب — طبقة تانية فوق نفس الـREST بلا عميل محتاجها.
