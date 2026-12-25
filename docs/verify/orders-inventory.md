# جرد أوامر محجوب — كل بند ورقمه اللي يثبته

المصدر: `docs/verify/prompt-inventory-104.md` (١٠٤ وثيقة من ٢٢–٢٣ ديسمبر) + أوامر ٢٥ ديسمبر. كل صف فيه دليل واحد على الأقل: راوت حيّ أو ملف أو ميجريشن.

**قاعدة الحالة:** «تم» = حيّ ومتحقق (راوت بيرد ٢٠٠ أو كوميت أخضر). «جزء» = فيه جزء شغال وجزء لسه. «لسه» = مفيش تنفيذ.

## الـ٣٠ وثيقة القصيرة

| # | البند | الحالة | الدليل |
|---|---|---|---|
| S1 | AGENT CONTRACT — قايمة حقول العقد (Name · Mission · Role · Inputs · Reads/Writes · Frameworks · Thinking · Validation · Retry · Approval · Output Schema · Confidence · Escalation · Success/Failure · Dependencies · Logging · Version · Owner) | جزء | — |
| S2 | Chief Messaging Strategist — المخرجات (Core Message · Supporting · Brand Story · One Liner · Elevator · Tagline · Voice · Vocabulary · Forbidden · Hooks · Trust · CTA Library · FAQ · Objection) | جزء | — |
| S3 | الـJSON schema للمخرج (summary … sources) | تم | lib/runs/output-contract.ts + test |
| S4 | Fact validation (Score · Authority · Freshness · Bias · Consistency · Primary Source · Reject anonymous/clickbait) | تم | lib/analyze/site.ts (مصدر واقتباس) + /api/analyze |
| S5 | Organizations (Brand Brain · Knowledge · Users · Roles · Projects · Clients · AI Settings · API Keys · Budgets · Templates · استقلال المنظمات) | جزء | — |
| S6 | Workspace (Brand · Products · Research · Offers · Campaigns · Files · Assets · Analytics · Memory · كل حاجة بنسخ) | جزء | — |
| S7 | Queue (Research · Strategy · Assets · Optimization · Reports · Exports · Retries · Priority · Timeout · Cancellation) | جزء | /api/jobs/tick + lib/jobs/queue.ts |
| S8 | Scheduler (…Hourly/Daily/Weekly/Monthly) | جزء | /api/schedules/tick + lib/jobs/schedule.ts |
| S9 | Notifications (Email · In-App · WhatsApp · Slack · …) | تم | /notifications (حيّ 200) |
| S10 | Audit (User · Agent · Prompt · Decision · Approval · Deletion · Version) | جزء | — |
| S11 | Observability (Latency · Failures · Retries · Hallucinations · Token Usage · Model Usage · Queue Health · Dashboards · Alerts · Tracing) | جزء | — |
| S12 | Feature flags (Beta · Experimental · Internal · Enterprise · Disabled · لكل منظمة) | جزء | — |
| S13 | Plugins (Meta · Google · TikTok · Snapchat · GA4 · Shopify · Woo · Salla · Zid · HubSpot · Salesforce · Zapier · n8n · معزولة) | تم | /plugins + /api/plugins + 0033 (plugins · plugin_runs) |
| S14 | Custom agents (Name · Owner · Version · Category · Frameworks · Prompt · Outputs · Tests · Share · Clone) | جزء | — |
| S15 | API gateway (Auth · Authz · Rate Limits · Caching · Monitoring · Versioning · REST · GraphQL · Webhooks) | جزء | — |
| S16 | Reasoning tree (Goal → Research → Facts → Evidence → Hypotheses → Evaluation → Decision → Recommendation، محفوظ للأبد) | جزء | — |
| S17 | CEO Memory (…Goals · Vision · Risks · Priorities) | جزء | /company + 0031 (playbooks · ceo_memory) |
| S18 | Knowledge / Playbooks (SOPs · Frameworks · Decision Rules · … Playbooks) | جزء | — |
| S19 | Self-critique (٧ أسئلة: فهمت؟ فريموركات؟ دليل ناقص؟ هلوسة؟ خالف البراند فويس؟ خدم الهدف؟ بديل أحسن؟) | جزء | — |
| S20 | Peer review (Research reviews Competitor · Strategy reviews Research · Creative reviews Strategy · Copy reviews Creative · QA reviews all · Director reviews QA، والخلافات تتسجل) | جزء | — |
| S21 | Approvals (Positioning · Offer · Pricing · Publishing · Campaign Launch · Budget Increase · Brand Changes) | جزء | — |
| S22 | Self-improvement (Learn · Store · Compare · Measure · Replace · Improve، وكل نسخة تتفوق، واختبارات انحدار) | جزء | — |
| S23 | UI components (Cards · Tables · Kanban · Charts · Editors · Rich Text · Prompt Editor · Workflow Builder · Mind Map · Graph Viewer · Timeline · Approval Panel · Agent Console · Execution Viewer · Logs) | جزء | — |
| S24 | Agent builder (Name · Mission · Role · Inputs · Outputs · Frameworks · Prompt · Memory · Validation · Tests · Version، من غير كود) | تم | /builder + /api/agents |
| S25 | Playground (Run Prompt · Compare Models · Compare Prompts · Compare Outputs · Compare Costs · Store Results) | تم | /playground + /api/playground |
| S26 | Benchmarks (Datasets: Research · Copywriting · Media Buying · Brand · Positioning · Messaging · Offers · Analytics، وكل وكيل لازم يتفوق على نسخته) | تم | /benchmarks + /api/benchmark/run + 0032 |
| S27 | «الأوامر نفذها باحترافية… مش مجرد منظر… خبرة ٢٠ سنة… معتمدة على كل البرومت بالظبط» | تم | — |
| S28 | «نفّذ أوامر تدفق… وإلغي بحث الشغل والتقديمات خلاص… وكمّل بدون توقف» | تم | — |
| S29 | «كمّل البرومتات اللي بعتهالك… وضيف اللي يخرّج النتيجة» | تم | — |
| S30 | «تحليل السوق والمنافسين · السوشيال · السايت · كوبيز · أوفرز · نقاط قوة وضعف» | جزء | — |

**عدّاد القصيرة:** 30 بند · 10 تم · 20 جزء · 0 لسه.

## الـ٧٤ وثيقة الطويلة

العدّاد من `docs/verify/prompt-inventory-104.md`: **٣٥ تم · ٢٤ جزء · ١٤ لسه · ١ سؤال**. أبرز اللي اتبنى منها بعد آخر تحديث: خريطة البرين (`/graph`)، مؤشرات الأداء (`/kpi`)، A/B (`/ab` + `0034`)، توليد البرين بالـAI (`/ask` + `/api/brain/generate`).

## أوامر ٢٥ ديسمبر (بعد التقفيلة)

| الأمر | الحالة | الرقم اللي يثبته |
|---|---|---|
| غلاف التقرير بالأرقام الحقيقية (٢٠ · ١٣ · ٢ · ١١ · ٦ · ١) | تم | `/report` غلاف حيّ: «20 مرحلة · 13 طلّعت مخرج حالي · 2 خلصوا · 11 معلّمين · 6 stale · 1 مرفوض» — كله من `run_stages` |
| الشحن = تعارض مفتوح، مفيش رقم في أي مسودة | تم | ٣ تعارضات مفتوحة في `brand_brain_conflicts` + قسم «حقول فيها تعارض مفتوح» في التقرير |
| الفورم يتحول لـAI-first | تم | `/ask` (توليد بضغطة) + `/api/brain/generate` + `lib/brain/generate.ts` + ٧ اختبارات |
| حارس 401/403 للبحث | تم | `lib/analyze/brave-guard.ts` + ٥ اختبارات + مربوط في `lib/analyze/search.ts` |
| ميجريشنات إضافية | تم | 0033 (plugins) · 0034 (experiments) — متطبقة ومتحققة، وكل عدّاد قديم زي الـsnapshot |
| retry مش لولبي | تم | `lib/runs/retry.ts` + ٤ اختبارات + مربوط في `/api/run` |
| Plugins | تم | `/plugins` ٢٠٠ · صف `plugin_runs` حقيقي نجح في ١١٩٧مللي |
| مؤشرات الأداء مدخلات/مخرجات منفصلة | تم | `/kpi` حيّ: مدخلات ٢٧٫٩٪ (١٧/٦١) · مخرجات ٠٪ (٠/٣٢) |
| A/B | تم | `/ab` ٢٠٠ + `lib/ab/score.ts` + ٦ اختبارات |
| توسيع المستخرج على الـ٦١ حقل | تم | `lib/brand/inputs.ts` + ٤ اختبارات + مربوط في `/api/brand/autofill` |
| تحقق الباندل ١٢٩٩/١٩٤٩ وSAVE10 | لسه — مسدود | تعارضين مفتوحين: `products.json` ٤١٠ · مفيش جداول كتالوج · Shopify admin passkey/Google + hCaptcha |
| Brave كمزوّد بحث | لسه — مستني المفتاح | لينك الفاولت اتبعت؛ القيمة الحالية `AQ.` = مفتاح Gemini مش Brave |
| البرين ٦٠٪+ | لسه | ١٨٫٣٪ (١٧/٩٣) · مدخلات ٢٧٫٩٪ — التوليد بالـAI جاهز، محتاج مفتاح البحث عشان يشتغل على السوق |
