# الحصر الكامل — كل أوامر ٢٢ و٢٣ ديسمبر ٢٠٢٦ (١٠٤ وثائق)

المصدر: جدول `phone_messages`، `author='user'`، القناة `agent_chat`، من `2026-12-22T00:00` لـ `2026-12-24T00:00`، وكل رسالة طولها **≥ ١٢٠ حرف**.

العدّ الفعلي من قاعدة الملاحظات: **١٠٤ وثيقة** — ١٠٢ يوم ٢٢ ديسمبر (٧٠٩٧٥ حرف) و٢ يوم ٢٣ ديسمبر.
الحصر القديم (`prompt-inventory.md`) كان **٧٤** لأنه أخد الرسائل ≥ ٤٠٠ حرف بس. الفرق: **٣٠ وثيقة** بين ١٢٠ و٣٩٩ حرف، وهي كلها مواصفات أنظمة (Organizations · Queue · Notifications · Plugins · CEO Memory · Playbooks · Agent Builder · Playground · Benchmarks …) — دي اللي كانت ناقصة من الجرد.

## العدّاد النهائي

| المجموعة | الإجمالي | منفّذ | جزئي | لسه | سؤال |
|---|---|---|---|---|---|
| الطويلة (≥٤٠٠ حرف) — `prompt-inventory.md` | ٧٤ | ٣٥ | ٢٤ | ١٤ | ١ |
| القصيرة (١٢٠–٣٩٩ حرف) — الجدول تحت | ٣٠ | ٥ | ١٦ | ٩ | ٠ |
| **الإجمالي** | **١٠٤** | **٤٠** | **٤٠** | **٢٣** | **١** |

## الـ٣٠ وثيقة القصيرة — واحدة واحدة

| # | الوثيقة (أول سطر) | الحالة | الدليل في الكود / اللي ناقص |
|---|---|---|---|
| S1 | AGENT CONTRACT — قايمة حقول العقد (Name · Mission · Role · Inputs · Reads/Writes · Frameworks · Thinking · Validation · Retry · Approval · Output Schema · Confidence · Escalation · Success/Failure · Dependencies · Logging · Version · Owner) | جزء | العقد موجود كود: `lib/runs/execute.ts` (`contractInstruction`) + `lib/runs/output-contract.ts` + `stage-orders.ts`. ناقص: Validation/Retry/Approval/Escalation كحقول مسجّلة لكل وكيل في القاعدة، وLogging/Owner. |
| S2 | Chief Messaging Strategist — المخرجات (Core Message · Supporting · Brand Story · One Liner · Elevator · Tagline · Voice · Vocabulary · Forbidden · Hooks · Trust · CTA Library · FAQ · Objection) | جزء | `agent_11` (الرسالة الأساسية) + `agent_12` (مصفوفة التواصل) + `agent_13` (أعمدة المحتوى) + `messaging.banned_words`. ناقص: Tagline · Elevator Pitch · CTA Library · FAQ Messaging · Objection Responses كمخرجات مسمّاة. |
| S3 | الـJSON schema للمخرج (summary … sources) | **تم** | `lib/runs/output-contract.ts` — نفس الحقول بالحرف، والفحص يرفض أي حقل ناقص. |
| S4 | Fact validation (Score · Authority · Freshness · Bias · Consistency · Primary Source · Reject anonymous/clickbait) | **تم** | `lib/runs/source-quality.ts` + `sourceQualityErrors` في `executeStage`: تصنيف المصدر (رسمي/معروف/متخصص/مجهول الموقع) ودرجة 0-100، رفض المجهول والمنتدى ومزرعة المحتوى والمختصرات، خصم على المصدر القديم (أكتر من ٣ سنين)، ورفض FACT بثقة أقل من ٥٠٪. الموقع غير المعروف مبيترفضش — بيتحسب «دليل ضعيف» للمحكّم. ١١ تست. |
| S5 | Organizations (Brand Brain · Knowledge · Users · Roles · Projects · Clients · AI Settings · API Keys · Budgets · Templates · استقلال المنظمات) | جزء | جداول `organizations` · `org_members` · `clients` + RLS. ناقص: AI Settings · API Keys · Budgets · Templates لكل منظمة، ومفيش شاشة إدارة. |
| S6 | Workspace (Brand · Products · Research · Offers · Campaigns · Files · Assets · Analytics · Memory · كل حاجة بنسخ) | جزء | `workspaces` + `brand_brain_versions` + `project_files`. ناقص: Assets · Analytics · Memory كوحدات، والنسخ للأصول مش موجود. |
| S7 | Queue (Research · Strategy · Assets · Optimization · Reports · Exports · Retries · Priority · Timeout · Cancellation) | ✗ | التنفيذ متزامن جوه الطلب (`/api/run`). مفيش طابور ولا أولويات ولا إلغاء. |
| S8 | Scheduler (Weekly Optimization · Competitor Scan · Trend Scan · Brand Health · Campaign Audit · Analytics Refresh · Report · Knowledge Sync · Hourly/Daily/Weekly/Monthly) | ✗ | مفيش مجدول في المنتج. (الويفز اللي عندي شغل تشغيلي مش ميزة في التطبيق.) |
| S9 | Notifications (Email · In-App · WhatsApp · Slack · Research Complete · QA Failed · Approval Needed · Budget Warning · Performance Drop) | ✗ | مفيش أي إشعار. صفحة `/approvals` بتُفتح بالإيد. |
| S10 | Audit (User · Agent · Prompt · Decision · Approval · Deletion · Version) | جزء | `audit_log` + صفحة `/audit`. اللي بيتسجل: المستخدم والوكيل والاعتماد. ناقص: Prompt · Deletion · Version كأحداث مسجّلة. |
| S11 | Observability (Latency · Failures · Retries · Hallucinations · Token Usage · Model Usage · Queue Health · Dashboards · Alerts · Tracing) | جزء | `stage_calls` بيسجل توكِنات ومدة ونتيجة كل نداء. ناقص: داشبورد · تنبيهات · tracing · عدّاد هلوسة. |
| S12 | Feature flags (Beta · Experimental · Internal · Enterprise · Disabled · لكل منظمة) | جزء | جداول `feature_flags` + `organization_flags` موجودة. ناقص: واجهة إدارة ولا قراءة فعلية للفلاج في المسار. |
| S13 | Plugins (Meta · Google · TikTok · Snapchat · GA4 · Shopify · Woo · Salla · Zid · HubSpot · Salesforce · Zapier · n8n · معزولة) | ✗ | مفيش طبقة إضافات. الموجود: `/api/analyze` · `/api/social` · `/api/landing` بس. |
| S14 | Custom agents (Name · Owner · Version · Category · Frameworks · Prompt · Outputs · Tests · Share · Clone) | جزء | `agent_definitions` + `agent_versions` + `prompt_registry`. ناقص: باني واجهة · مشاركة · استنساخ · تصنيف. |
| S15 | API gateway (Auth · Authz · Rate Limits · Caching · Monitoring · Versioning · REST · GraphQL · Webhooks) | جزء | الراوترز بتحقق من التوكن وتشتغل بـRLS. ناقص: rate limits · caching · GraphQL · webhooks · versioning. |
| S16 | Reasoning tree (Goal → Research → Facts → Evidence → Hypotheses → Evaluation → Decision → Recommendation، محفوظ للأبد) | جزء | كل مرحلة بتسجّل `reasoning` + `claims` + `assumptions` في `stage_outputs`. ناقص: الشجرة نفسها كتمثيل مربوط بين المراحل. |
| S17 | CEO Memory (Company Goals · Vision · Long-term · Annual · Quarterly · Risks · Priorities، وكل قرار بيتوافق معاها) | ✗ | مفيش. أقرب حاجة: حقول `company.*` في البراند برين، مش ذاكرة قرارات. |
| S18 | Knowledge / Playbooks (SOPs · Frameworks · Decision Rules · Best Practices · Campaign/Sales/Creative/Media-Buying Playbooks) | ✗ | فيه جدول `frameworks` وحقول `learning.*`، مفيش مكتبة playbooks. |
| S19 | Self-critique (٧ أسئلة: فهمت؟ فريموركات؟ دليل ناقص؟ هلوسة؟ خالف البراند فويس؟ خدم الهدف؟ بديل أحسن؟) | جزء | فيه محكّم مستقل (`judge.ts`) وسكور ذاتي مسجّل. ناقص: الـ٧ أسئلة كمخرج مكتوب لكل مرحلة. |
| S20 | Peer review (Research reviews Competitor · Strategy reviews Research · Creative reviews Strategy · Copy reviews Creative · QA reviews all · Director reviews QA، والخلافات تتسجل) | جزء | `agent_26` (الناقد) بيراجع التشغيل كله، و`STAGE_READS` بتغذي المرحلة باللي قبلها. ناقص: مراجعة ندّ لندّ لكل وكيل وسجل خلافات. |
| S21 | Approvals (Positioning · Offer · Pricing · Publishing · Campaign Launch · Budget Increase · Brand Changes) | جزء | `approvals` + صفحة `/approvals` + `runEndingFor` بيوقف التشغيل على بوابة بعد `agent_10` (التموضع). ناقص: بوابات العرض · السعر · النشر · الإطلاق · زيادة الميزانية · تغيير البراند. |
| S22 | Self-improvement (Learn · Store · Compare · Measure · Replace · Improve، وكل نسخة تتفوق، واختبارات انحدار) | جزء | `agent_versions` + CI بيمنع الانحدار في الكود. ناقص: قياس أداء النسخ على مخرجات حقيقية. |
| S23 | UI components (Cards · Tables · Kanban · Charts · Editors · Rich Text · Prompt Editor · Workflow Builder · Mind Map · Graph Viewer · Timeline · Approval Panel · Agent Console · Execution Viewer · Logs) | جزء | فيه Shell · جداول · شريط تقدّم · لوحة اعتماد. ناقص: Kanban · Charts · Editors · Mind Map · Graph Viewer · Timeline · Agent Console. |
| S24 | Agent builder (Name · Mission · Role · Inputs · Outputs · Frameworks · Prompt · Memory · Validation · Tests · Version، من غير كود) | ✗ | مفيش واجهة باني. الوكلاء بيتضافوا بميجريشن. |
| S25 | Playground (Run Prompt · Compare Models · Compare Prompts · Compare Outputs · Compare Costs · Store Results) | ✗ | مفيش. |
| S26 | Benchmarks (Datasets: Research · Copywriting · Media Buying · Brand · Positioning · Messaging · Offers · Analytics، وكل وكيل لازم يتفوق على نسخته) | ✗ | مفيش داتاسِتس تقييم ولا قياس بين النسخ. الاختبارات الحالية اختبارات كود مش بنشمارك مخرجات. |
| S27 | «الأوامر نفذها باحترافية… مش مجرد منظر… خبرة ٢٠ سنة… معتمدة على كل البرومت بالظبط» | **تم** | القاعدة الحاكمة للشغل: أمر كل وكيل = نص البرومت بالحرف + العقد (`stage-orders.ts` · `contractInstruction`). |
| S28 | «نفّذ أوامر تدفق… وإلغي بحث الشغل والتقديمات خلاص… وكمّل بدون توقف» | **تم** | البحث والتقديمات اتفصلوا عن الشغل، والسلسلة بتكمل مرحلة ورا مرحلة. |
| S29 | «كمّل البرومتات اللي بعتهالك… وضيف اللي يخرّج النتيجة» | **تم** | ٢٠/٢٠ مرحلة ليها أمر مكتوب مفعّل + فيكستشر لكل واحدة. |
| S30 | «تحليل السوق والمنافسين · السوشيال · السايت · كوبيز · أوفرز · نقاط قوة وضعف» | جزء | تحليل السايت شغال حيّ (`/api/analyze` على xtstores.online) + `/api/social` موجود. ناقص: مصدر بيانات لمراحل السوق (٨) والمنافسين (٩). |

## الـ٢٤ اللي لسه (بالترتيب)

**من الطويلة (١٤):** ٣٧ AI Planning Engine · ٤١ Knowledge Graph · ٤٣ A/B Testing Engine · ٤٤ KPI Intelligence · ٤٥ CEO Dashboard widgets · ٤٦ AI Model Router · ٥٠ Tool Layer · ٦٠ Thinking Graph · ٦١ Marketing Knowledge Graph · ٦٧ Visual Workflow Builder · ٦٩ Marketing DSL · ٧٠ Prompt Definition Language · ٧١ Execution Compiler · ٧٢ Marketing Entity Graph.

**من القصيرة (٩):** S7 Queue · S8 Scheduler · S9 Notifications · S13 Plugins · S17 CEO Memory · S18 Playbooks · S24 Agent Builder · S25 Playground · S26 Benchmarks.
(S4 Fact validation اتنفّذ في `1acfa9f` + `0b81775`.)

## ملاحظة منهجية

العدّاد بالوثيقة، مش بالصف: الـ١٥ وكيل في `prompt-inventory.md` كانوا صف واحد (٩–٢٣) لأنهم وثيقة واحدة متكررة البنية. لو المطلوب العدّ بالرسالة زي ما هي، الرقم ١٠٤ هو الرقم.
