# خريطة التغطية — كل بند في الـ١٠٤ وثيقة، وفين اتحقق

الحالة هنا مبنية على **قراءة الكود + تشغيل `tsc` و`vitest`**، مش على الحصر القديم. الحصر التفصيلي بالاقتباسات في `docs/verify/prompt-inventory-104.md`، والجدول الكامل للـ١٠٤ وثيقة في `docs/verify/coverage-104.md`.

## الـ٣٠ وثيقة القصيرة

| # | المطلوب | الحالة | الدليل |
|---|---|---|---|
| S1 | عقد الوكيل (٢١ حقل) | تم | `lib/runs/output-contract.ts` + `contractInstruction` + `0056`/`0057`: Validation/Retry/Approval/Escalation/الذاكرة/الاختبارات كأعمدة على `agent_versions`، وبتوصل لأمر المرحلة عبر `agentContractLines` |
| S2 | مخرجات استراتيجي الرسائل (شعار · إليفيتور · مكتبة CTA · FAQ · اعتراضات) | تم | حقول البراند برين: `messaging.elevator_pitch` · `messaging.cta_library` · `audience.objections` |
| S3 | JSON schema للمخرج | تم | `OUTPUT_FIELDS` + `validateOutput` |
| S4 | فحص الحقائق والمصادر | تم | `lib/runs/source-quality.ts` |
| S5 | المنظمات (إعدادات · مفاتيح · ميزانيات · قوالب) | تم | `0049` + `/org`: موديلات · سقف ميزانية وعدّاد · قوالب · مفاتيح بالبصمة (المفتاح بيظهر مرة واحدة) · `ORG_BUDGET=on` بيخلّي السقف يوقف المرحلة (`budgetGate`). **المفتاح لسه مش بيتقبل على أي راوت** — القرار إيه الراوتات اللي تقبله |
| S6 | الـworkspace (أصول · تحليلات · ذاكرة · نسخ) | تم | `/assets` + `lib/workspace/assets.ts` + `brand_brain_versions` |
| S7 | الطابور (٩ أنواع) | تم | `report_generation` · `analytics_refresh` · `brand_health` · `optimization` · `export` (بَكِت `exports` + لينك موقّع ساعة، `0058`)؛ `research`/`strategy`/`assets` مراحل من `/run` مش شغل طابور |
| S8 | الجدولة | جزئي | `lib/jobs/schedule.ts` + `/schedules`؛ cron على الـWorker على فرع لوحده |
| S9 | الإشعارات | تم | `notifications` + `lib/notify` + `/notifications` |
| S10 | التدقيق (مستخدم · وكيل · برومت · قرار · اعتماد · حذف · نسخة) | تم | `audit_log` + `/audit` + `auditRow`/`versionRow` في `app/api/agents/route.ts` |
| S11 | المراقبة (زمن · فشل · تتبع · صحة طابور · تنبيهات) | تم | `lib/obs/metrics.ts` + `/obs` |
| S12 | أعلام الميزات | تم | `/flags` + `lib/flags/flags.ts` (قايمة مقروءة حقيقية) |
| S13 | الإضافات | جزئي | `lib/plugins/registry.ts` + `/plugins`؛ **مفيش موصّلات حقيقية** (محتاجة اعتمادات) |
| S14 | وكلاء مخصصون (تصنيف · مشاركة · استنساخ) | تم | `0051` + `/agents` + `lib/agents/library.ts` |
| S15 | البوابة (حدود · كاش · تتبع · إصدار · REST · webhooks) | تم | `lib/gateway/*` + `0049`؛ **GraphQL مرفوض بقرار مكتوب** |
| S16 | شجرة التفكير | تم | `lib/runs/reasoning.ts` + `/reasoning` |
| S17 | ذاكرة الإدارة | تم | `ceo_memory` + `/ceo` |
| S18 | البلاي بوكس | تم | `playbooks` + `0054` (نطاق بالمراحل) |
| S19 | النقد الذاتي (٧ أسئلة) | تم | `SELF_CRITIQUE_QUESTIONS` |
| S20 | مراجعة الندّ للندّ | تم | `lib/runs/peer.ts` + `0052` + `/peers` |
| S21 | البوابات (٧) | تم | `lib/runs/gates.ts` (`APPROVAL_GATES=all`) |
| S22 | التحسين الذاتي (قياس النسخ) | تم | `0055` + `lib/agents/version-stats.ts` + عمود في `/agents` |
| S23 | مكوّنات الواجهة | تم | `components/ui/*` |
| S24 | باني الوكلاء | تم | `/builder` + `POST /api/agents` + `0056` (الذاكرة والتحقق والاختبارات كحقول) |
| S25 | الـplayground | تم | `/playground` + `lib/ai/*` |
| S26 | المقارنات (benchmarks) | تم | `lib/bench/scoring.ts` + `/benchmarks` |
| S27 | تنفيذ البرومت بالحرف | تم | `lib/runs/stage-orders.ts` |
| S28 | إلغاء البحث والتقديمات | تم | — |
| S29 | أمر لكل مرحلة | تم | ٢٠ مرحلة × أمر + فيكستشر |
| S30 | تحليل السوق والمنافسين | تم | `/api/analyze` حيّ + `/api/competitors` بيقرا صفحة كل منافس؛ ومع `STAGE_EVIDENCE=on` مرحلة السوق (`agent_8`) بتاخد دليل حقيقي: نتائج بحث + صفحات المنافسين، كل سطر بلينكه، والناقص بيسمّي سببه (`lib/runs/evidence.ts` · `evidence-collect.ts`) |

## الفاضل فعلًا — تلات قرارات، مش شغل كود

1. **موصّلات الإضافات** (S13): محتاجة اعتمادات Meta/GA4/Shopify… — قرار ومفاتيح من المالك.
2. **cron على الـWorker** (S8): التحقق جاهز على فرع `cron/scheduler-tick`، والتفعيل قرار نشر.
3. **مفاتيح المنظمة** (S5): بتتصدر وبتتخزّن بالبصمة، ومفيش راوت لسه بيقبلها — القرار: أي راوتات تبقى مفتوحة بمفتاح منظمة، وبأي صلاحية.
**اتعمل:** حقول العقد لكل وكيل (`0056` + `0057` + `agentContractLines`) · دليل مرحلة السوق (`STAGE_EVIDENCE`) · سقف ميزانية المنظمة بيمنع فعلًا (`ORG_BUDGET`) · محرك الدفع عند الاستلام وحركة الأوردر (`0059`) · كتالوج المقاييس · PRD مربوط بالكود · لغة التصميم كتوكنز وقواعد · مجموعة `docs/specs` المرقّمة · مكتبة الفريموركات (٦٠ + ٩) مع `FRAMEWORK_LIBRARY`.

**ومرفوض بقرار:** GraphQL · وكلاء المحتوى الإضافيين في الروستر (التعريف موثّق ومش مضاف).
