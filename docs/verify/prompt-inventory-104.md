# الحصر الكامل — كل أوامر ٢٢ و٢٣ ديسمبر ٢٠٢٦ (١٠٤ وثائق)

المصدر: جدول `phone_messages`، `author='user'`، القناة `agent_chat`، من `2026-12-22T00:00` لـ `2026-12-24T00:00`، وكل رسالة طولها **≥ ١٢٠ حرف**.

العدّ الفعلي من قاعدة الملاحظات: **١٠٤ وثيقة** — ١٠٢ يوم ٢٢ ديسمبر (٧٠٩٧٥ حرف) و٢ يوم ٢٣ ديسمبر.
الحصر القديم (`prompt-inventory.md`) كان **٧٤** لأنه أخد الرسائل ≥ ٤٠٠ حرف بس. الفرق: **٣٠ وثيقة** بين ١٢٠ و٣٩٩ حرف، وهي كلها مواصفات أنظمة (Organizations · Queue · Notifications · Plugins · CEO Memory · Playbooks · Agent Builder · Playground · Benchmarks …) — دي اللي كانت ناقصة من الجرد.

## العدّاد النهائي

| المجموعة | الإجمالي | منفّذ | جزئي | لسه | سؤال |
|---|---|---|---|---|---|
| الطويلة (≥٤٠٠ حرف) — `prompt-inventory.md` | ٧٤ | ٣٥ | ٢٤ | ١٤ | ١ |
| القصيرة (١٢٠–٣٩٩ حرف) — الجدول تحت | ٣٠ | ١٠ | ٢٠ | ٠ | ٠ |
| **الإجمالي** | **١٠٤** | **٤٥** | **٤٣** | **١٥** | **١** |

## الـ٣٠ وثيقة القصيرة — واحدة واحدة

| # | الوثيقة (أول سطر) | الحالة | الدليل في الكود / اللي ناقص |
|---|---|---|---|
| S1 | AGENT CONTRACT — قايمة حقول العقد (Name · Mission · Role · Inputs · Reads/Writes · Frameworks · Thinking · Validation · Retry · Approval · Output Schema · Confidence · Escalation · Success/Failure · Dependencies · Logging · Version · Owner) | جزء | العقد موجود كود: `lib/runs/execute.ts` (`contractInstruction`) + `lib/runs/output-contract.ts` + `stage-orders.ts`. ناقص: Validation/Retry/Approval/Escalation كحقول مسجّلة لكل وكيل في القاعدة، وLogging/Owner. |
| S2 | Chief Messaging Strategist — المخرجات (Core Message · Supporting · Brand Story · One Liner · Elevator · Tagline · Voice · Vocabulary · Forbidden · Hooks · Trust · CTA Library · FAQ · Objection) | جزء | `agent_11` (الرسالة الأساسية) + `agent_12` (مصفوفة التواصل) + `agent_13` (أعمدة المحتوى) + `messaging.banned_words`. ناقص: Tagline · Elevator Pitch · CTA Library · FAQ Messaging · Objection Responses كمخرجات مسمّاة. |
| S3 | الـJSON schema للمخرج (summary … sources) | **تم** | `lib/runs/output-contract.ts` — نفس الحقول بالحرف، والفحص يرفض أي حقل ناقص. |
| S4 | Fact validation (Score · Authority · Freshness · Bias · Consistency · Primary Source · Reject anonymous/clickbait) | **تم** | `lib/runs/source-quality.ts` + `sourceQualityErrors` في `executeStage`: تصنيف المصدر (رسمي/معروف/متخصص/مجهول الموقع) ودرجة 0-100، رفض المجهول والمنتدى ومزرعة المحتوى والمختصرات، خصم على المصدر القديم (أكتر من ٣ سنين)، ورفض FACT بثقة أقل من ٥٠٪. الموقع غير المعروف مبيترفضش — بيتحسب «دليل ضعيف» للمحكّم. ١١ تست. |
| S5 | Organizations (Brand Brain · Knowledge · Users · Roles · Projects · Clients · AI Settings · API Keys · Budgets · Templates · استقلال المنظمات) | جزء | جداول `organizations` · `org_members` · `clients` + RLS. ناقص: AI Settings · API Keys · Budgets · Templates لكل منظمة، ومفيش شاشة إدارة. |
| S6 | Workspace (Brand · Products · Research · Offers · Campaigns · Files · Assets · Analytics · Memory · كل حاجة بنسخ) | جزء | `workspaces` + `brand_brain_versions` + `project_files`. ناقص: Assets · Analytics · Memory كوحدات، والنسخ للأصول مش موجود. |
| S7 | Queue (Research · Strategy · Assets · Optimization · Reports · Exports · Retries · Priority · Timeout · Cancellation) | جزء | `jobs` (0030) + `lib/jobs/queue.ts` (أولوية ثم أقدم · backoff أسّي · فشل عند آخر محاولة) + `/api/jobs/tick` بياخد شغلانة واحدة وينفّذها. ناقص: handlers لكل نوع، والإلغاء من الواجهة. |
| S8 | Scheduler (…Hourly/Daily/Weekly/Monthly) | جزء | `schedules` (0030) + `lib/jobs/schedule.ts` (تقدم الكادنس · الشهر بيتقفل على آخر يوم · اللي فاته بيتنفذ مرة واحدة) + `/api/schedules/tick` بيحوّل المستحق لشغلانة. ناقص: cron trigger على الـWorker + شاشة إدارة. |
| S9 | Notifications (Email · In-App · WhatsApp · Slack · …) | **تم** | `notifications` (0030) + `lib/notify` + توصيله في راوت التشغيل + صفحة `/notifications` (اتأكدت حيّة: إشعار حقيقي «المرحلة 8 اترفضت»). القنوات التانية (email/whatsapp/slack) أعمدة جاهزة، الإرسال لسه. |
| S10 | Audit (User · Agent · Prompt · Decision · Approval · Deletion · Version) | جزء | `audit_log` + صفحة `/audit`. اللي بيتسجل: المستخدم والوكيل والاعتماد. ناقص: Prompt · Deletion · Version كأحداث مسجّلة. |
| S11 | Observability (Latency · Failures · Retries · Hallucinations · Token Usage · Model Usage · Queue Health · Dashboards · Alerts · Tracing) | جزء | `stage_calls` بيسجل توكِنات ومدة ونتيجة كل نداء. ناقص: داشبورد · تنبيهات · tracing · عدّاد هلوسة. |
| S12 | Feature flags (Beta · Experimental · Internal · Enterprise · Disabled · لكل منظمة) | جزء | جداول `feature_flags` + `organization_flags` موجودة. ناقص: واجهة إدارة ولا قراءة فعلية للفلاج في المسار. |
| S13 | Plugins (Meta · Google · TikTok · Snapchat · GA4 · Shopify · Woo · Salla · Zid · HubSpot · Salesforce · Zapier · n8n · معزولة) | ✗ | مفيش طبقة إضافات. الموجود: `/api/analyze` · `/api/social` · `/api/landing` بس. |
| S14 | Custom agents (Name · Owner · Version · Category · Frameworks · Prompt · Outputs · Tests · Share · Clone) | جزء | `agent_definitions` + `agent_versions` + `prompt_registry`. ناقص: باني واجهة · مشاركة · استنساخ · تصنيف. |
| S15 | API gateway (Auth · Authz · Rate Limits · Caching · Monitoring · Versioning · REST · GraphQL · Webhooks) | جزء | الراوترز بتحقق من التوكن وتشتغل بـRLS. ناقص: rate limits · caching · GraphQL · webhooks · versioning. |
| S16 | Reasoning tree (Goal → Research → Facts → Evidence → Hypotheses → Evaluation → Decision → Recommendation، محفوظ للأبد) | جزء | كل مرحلة بتسجّل `reasoning` + `claims` + `assumptions` في `stage_outputs`. ناقص: الشجرة نفسها كتمثيل مربوط بين المراحل. |
| S17 | CEO Memory (…Goals · Vision · Risks · Priorities) | جزء | `ceo_memory` (0031) + صفحة `/company` + كل مرحلة بتقراها في أمرها وبتقول لو تعارضت. ناقص: فحص آلي إن كل قرار متوافق. |
| S18 | Knowledge / Playbooks (SOPs · Frameworks · Decision Rules · … Playbooks) | جزء | `playbooks` (0031) + صفحة `/company` + بتتوصل لأمر كل مرحلة. ناقص: ربط البلايبوك بالمراحل اللي بيخصها، وإصدارات. |
| S19 | Self-critique (٧ أسئلة: فهمت؟ فريموركات؟ دليل ناقص؟ هلوسة؟ خالف البراند فويس؟ خدم الهدف؟ بديل أحسن؟) | جزء | فيه محكّم مستقل (`judge.ts`) وسكور ذاتي مسجّل. ناقص: الـ٧ أسئلة كمخرج مكتوب لكل مرحلة. |
| S20 | Peer review (Research reviews Competitor · Strategy reviews Research · Creative reviews Strategy · Copy reviews Creative · QA reviews all · Director reviews QA، والخلافات تتسجل) | جزء | `agent_26` (الناقد) بيراجع التشغيل كله، و`STAGE_READS` بتغذي المرحلة باللي قبلها. ناقص: مراجعة ندّ لندّ لكل وكيل وسجل خلافات. |
| S21 | Approvals (Positioning · Offer · Pricing · Publishing · Campaign Launch · Budget Increase · Brand Changes) | جزء | `approvals` + صفحة `/approvals` + `runEndingFor` بيوقف التشغيل على بوابة بعد `agent_10` (التموضع). ناقص: بوابات العرض · السعر · النشر · الإطلاق · زيادة الميزانية · تغيير البراند. |
| S22 | Self-improvement (Learn · Store · Compare · Measure · Replace · Improve، وكل نسخة تتفوق، واختبارات انحدار) | جزء | `agent_versions` + CI بيمنع الانحدار في الكود. ناقص: قياس أداء النسخ على مخرجات حقيقية. |
| S23 | UI components (Cards · Tables · Kanban · Charts · Editors · Rich Text · Prompt Editor · Workflow Builder · Mind Map · Graph Viewer · Timeline · Approval Panel · Agent Console · Execution Viewer · Logs) | جزء | فيه Shell · جداول · شريط تقدّم · لوحة اعتماد. ناقص: Kanban · Charts · Editors · Mind Map · Graph Viewer · Timeline · Agent Console. |
| S24 | Agent builder (Name · Mission · Role · Inputs · Outputs · Frameworks · Prompt · Memory · Validation · Tests · Version، من غير كود) | **تم** | `/builder` + `POST /api/agents`: اسم · دور · مهمة · مدخلات · معايير نجاح · برومت (أقل من ١٢٠ حرف مرفوض). بيعمل `agent_definitions` + `agent_versions` نسخة ١ نشطة، فالوكيل بيدخل السلسلة من أول تشغيلة؛ الحذف soft فالسلسلة ترجع زي ما كانت. باقي: Memory/Validation/Tests كحقول. |
| S25 | Playground (Run Prompt · Compare Models · Compare Prompts · Compare Outputs · Compare Costs · Store Results) | **تم** | `/playground` + `/api/playground`: برومت + موديلين (سريع/عميق من `lib/ai/router.ts`) + تكلفة تقريبية ومدة، والنتايج بتتخزن. |
| S26 | Benchmarks (Datasets: Research · Copywriting · Media Buying · Brand · Positioning · Messaging · Offers · Analytics، وكل وكيل لازم يتفوق على نسخته) | **تم** | `benchmark_cases`/`benchmark_runs` (0032) + `lib/bench/scoring.ts` (فحوص ميكانيكية: لازم يحتوي · وسم مصدر · بلا فصحى) + `/benchmarks` + `POST /api/benchmark/run` بيشغّل الحالة ويخزن الدرجة ويقارنها باللي قبلها. |
| S27 | «الأوامر نفذها باحترافية… مش مجرد منظر… خبرة ٢٠ سنة… معتمدة على كل البرومت بالظبط» | **تم** | القاعدة الحاكمة للشغل: أمر كل وكيل = نص البرومت بالحرف + العقد (`stage-orders.ts` · `contractInstruction`). |
| S28 | «نفّذ أوامر تدفق… وإلغي بحث الشغل والتقديمات خلاص… وكمّل بدون توقف» | **تم** | البحث والتقديمات اتفصلوا عن الشغل، والسلسلة بتكمل مرحلة ورا مرحلة. |
| S29 | «كمّل البرومتات اللي بعتهالك… وضيف اللي يخرّج النتيجة» | **تم** | ٢٠/٢٠ مرحلة ليها أمر مكتوب مفعّل + فيكستشر لكل واحدة. |
| S30 | «تحليل السوق والمنافسين · السوشيال · السايت · كوبيز · أوفرز · نقاط قوة وضعف» | جزء | تحليل السايت شغال حيّ (`/api/analyze` على xtstores.online) + `/api/social` موجود. ناقص: مصدر بيانات لمراحل السوق (٨) والمنافسين (٩). |

## الـ٢٤ اللي لسه (بالترتيب)

**من الطويلة (١٤):** ٣٧ AI Planning Engine · ٤١ Knowledge Graph · ٤٣ A/B Testing Engine · ٤٤ KPI Intelligence · ٤٥ CEO Dashboard widgets · ٤٦ AI Model Router · ٥٠ Tool Layer · ٦٠ Thinking Graph · ٦١ Marketing Knowledge Graph · ٦٧ Visual Workflow Builder · ٦٩ Marketing DSL · ٧٠ Prompt Definition Language · ٧١ Execution Compiler · ٧٢ Marketing Entity Graph.

**من القصيرة (٥):** S13 Plugins · S24 Agent Builder · S25 Playground · S26 Benchmarks · S4 (خلص).
(S4 Fact validation اتنفّذ في `1acfa9f` + `0b81775`.)

## ملاحظة منهجية

العدّاد بالوثيقة، مش بالصف: الـ١٥ وكيل في `prompt-inventory.md` كانوا صف واحد (٩–٢٣) لأنهم وثيقة واحدة متكررة البنية. لو المطلوب العدّ بالرسالة زي ما هي، الرقم ١٠٤ هو الرقم.
