# شاشات متشالة من الواجهة — إزاي ترجعها

**القرار:** المستخدم قرر في ٣١ ديسمبر ٢٠٢٦ إن شاشات الذكاء الاصطناعي والبراند برين متظهرش في الواجهة.
**اللي اتعمل:** اتشالت من `NAV_GROUPS` في `lib/nav.ts` بس.

**اللي ماتلمسش:** الجداول · الـAPI routes · المكوّنات · أي كود في `lib/`. الداتا والكود زي ما هما في الريبو.

**الشاشات المتشالة:** Brand brain · Brand facts · Brand graph · Copy · Ask the brand · Agents ·
Agent builder · Playground · Runs · Reasoning · Decisions · Peers · Benchmarks · Projects · KPIs ·
Monitoring · Experiments · Flags · Workflows · Schedules · Queue

## ترجيعها

افتح `lib/nav.ts`، ولاقي `NAV_GROUPS`، وضيف السطر في المجموعة المناسبة:

| الشاشة | المسار | المجموعة المقترحة |
|---|---|---|
| Brand brain | `/company` | Settings |
| Brand facts | `/brand` | Settings |
| Brand graph | `/graph` | Settings |
| Copy | `/copy` | Content |
| Ask the brand | `/ask` | Marketing |
| Agents | `/agents` | Apps |
| Agent builder | `/builder` | Apps |
| Playground | `/playground` | Apps |
| Runs | `/runs` | Apps |
| Reasoning | `/reasoning` | Apps |
| Decisions | `/decisions` | Home |
| Peers | `/peers` | Apps |
| Benchmarks | `/benchmarks` | Apps |
| Projects | `/projects` | Home |
| KPIs | `/kpi` | Analytics |
| Monitoring | `/obs` | Apps |
| Experiments | `/experiments` | Analytics |
| Flags | `/flags` | Apps |
| Workflows | `/workflow` | Apps |
| Schedules | `/schedules` | Apps |
| Queue | `/queue` | Orders |

الخط: `{ href: "/company", label: "Brand brain" },` جوه `items` بتاعة المجموعة.

المسارات نفسها لسه شغالة باللينك المباشر — الشيل من القايمة بس.
