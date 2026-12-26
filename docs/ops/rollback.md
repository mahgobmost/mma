# الرجوع — من الأسرع للأبطأ

القاعدة: **أسرع رجوع مش نشر كود جديد.** كل حاجة في الباتش متقفولة افتراضيًا، فإطفاء الإعداد بيرجّع السلوك القديم في ثواني.

## ١) إطفاء الميزة (ثواني)

خلي القيمة أي حاجة غير `on`:

| الإعداد | بترجّع إيه |
|---|---|
| `GATEWAY_GUARD` | بوابة الميدل وير — كل راوت زي الأول |
| `PEER_REVIEW` | تسجيل خلافات المراجعة يقف |
| `APPROVAL_GATES` | البوابات ترجع للتموضع بس |
| `FRAMEWORK_REASON` | سبب الفريمورك مش مطلوب |
| `TOOL_LAYER` | مفيش أداة بتتعرض ولا قرار بيتسجل |
| `QUEUE_HANDLERS` | هاندلر التحسين يقف بسبب مسمّى |
| `PLAYBOOK_SCOPING` | كل بلاي بوك يرجع لكل المراحل |
| `CACHE` | مفيش تخزين مؤقت |

## ٢) رجوع النشر (دقيقة)

```
npx wrangler deployments list
npx wrangler rollback <deployment-id>
```
وبعدها: `node scripts/smoke-routes.mjs --base https://mma.mahgobmost.workers.dev --landing-id <id> --json`

## ٣) رجوع الميجريشنات (آخر حل — بيفقد بيانات)

```sql
alter table stage_calls drop column if exists agent_version_id;              -- 0055
alter table playbooks drop column if exists stage_keys;                     -- 0054
alter table stage_outputs drop column if exists tool_decisions;             -- 0053
drop table if exists peer_reviews cascade;                                  -- 0052
alter table agent_definitions drop column if exists category, drop column if exists shared; -- 0051
drop table if exists project_assets cascade;                                -- 0050
drop table if exists organization_api_keys cascade;                         -- 0049
drop table if exists organization_settings cascade;                         -- 0049
alter table jobs drop column if exists canceled_at, drop column if exists canceled_by; -- 0048
drop table if exists workflows cascade;                                     -- 0047
drop table if exists project_plans cascade;                                 -- 0046
```

**بيضيع:** سجل الأدوات · سجل الخلافات · سجل الأصول · إعدادات المنظمات وبصمات مفاتيحها · الخطط وسلاسل المراحل · نطاق البلاي بوك · سجل إلغاء المهام · رقم النسخة على النداءات.
**مش بيضيع:** التشغيلات · مخرجات المراحل · النداءات · البراند برين · الوكلاء ونصوصهم.

## ٤) إشارات إن الرجوع لازم

- أي مسار في السموك اتغيّر عن الأساس → الـguard يتشال فورًا.
- `/` أو `/dashboard` أو `/studio` بيرجع خطأ أو صفحة فاضية → رجوع نشر.
- `/l/<id>` منشورة بقت 404 → رجوع نشر قبل أي تشخيص.
