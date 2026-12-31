# Mahgoub Marketing Agents

AI marketing operating system: one shared Brand Brain, agents that read it and write back through a versioned, approved write path, and no fabricated data.

Stack: Next.js (App Router, static export) · TypeScript · Tailwind v4 · Supabase (auth, Postgres, RLS) · Cloudflare Pages.

## Status

What runs today, and what each part waits on.

**Built and working**
- **Brand Brain**: 93 fields across 16 sections, every write versioned through `bb_write()`, `FACT` requires a source, tag promotion needs an approval row.
- **The chain**: 20 agents per workspace (8 → 27), each with an active prompt version the route checks before it starts any work (`lib/agents/readiness.ts`).
- **The run**: `POST /api/run` executes one stage at a time, stores the output, and never leaves a stage half-written. A stage that misses the gate is `flagged` and the chain continues; a rejection is capped at two attempts and then waits for a person.
- **Outputs**: the landing page (`lib/landing`), the channel posts (`lib/social`) and the seven-section report (`lib/report`) are built from text a stage wrote, never by a model writing markup. Each one is reachable from a screen: `/outputs` and the report button on `/run`.
- **Tagging**: a sentence the model left untagged is tagged by rule — `FACT` only on a match to a source the model itself declared, `ASSUMPTION` otherwise, and a number with no source stays bare (`lib/runs/tagging.ts`).

**Blocked on the model**
- The stage call itself. The free Workers AI allowance is spent (`4006`), so the chain sits at stage 18 with 8 → 17 stored and 19 → 27 pending. Nothing is lost: a run resumes at the first unfinished stage.
- Adding `GROQ_API_KEY` switches the provider with no code change (`createProvider` prefers an explicit key over the platform binding). Everything else is ready for it.

**How a cycle ends**
1. `POST /api/run` with `action: "next"` until the run reports done.
2. `GET /api/report?project=<id>` with the user's session token returns the finished HTML; print it to PDF. The `/run` screen does the same with its button.
3. The report opens with every flagged stage, by name and reason, then the seven sections, then the open fields as questions, then the numbers.

**Screens added after the first deploy**
- Orders and cash on delivery: `/orders` · `/orders/new` · `/orders/[id]` · `/cod` — the order's status is a state machine (`lib/cod/lifecycle.ts`), and the COD report measures confirmation, delivery, returns and the cost of a delivered parcel instead of assuming them.
- Numbers: `/bi` (every metric with its formula and its named gaps) and `/decisions` (price ladder, experiment sample size, option ranking).
- Trust: `/security` (the controls it has, the ones that are partial, the ones missing) and `/learning` (what the run history says should change, as proposals a person applies).

**Feature switches** — all off by default, listed with where each is read in `docs/ops/settings.md`: `GATEWAY_GUARD` · `PEER_REVIEW` · `APPROVAL_GATES` · `FRAMEWORK_REASON` · `FRAMEWORK_LIBRARY` · `TOOL_LAYER` · `QUEUE_HANDLERS` · `PLAYBOOK_SCOPING` · `CACHE` · `EXPORT_ENABLED` · `PLUGIN_HTTP` · `STAGE_EVIDENCE`.

**Spending ceilings** are not switches: the day's request counter (`DAILY_REQUEST_LIMIT`) and the organization's monthly token budget stop a model call before it is made, through `lib/ai/spend.ts`. A budget that is set is a budget — there is no flag to turn it on.

**Known limits**
- Rows written before `0028` have no `reasoning` or `recommendations`, and the report names them instead of pretending it read them.
- Only three stages get an independent judge (`agent_27`, `agent_15`, `agent_26`); every other stage's percentage is the model's own `quality_score`, and the report says which is which. The run screen says it too: the stage table marks a self-scored row, the output card names the source, and a row written before the flag existed says «مصدر السكور مش مسجّل» instead of guessing.
- The 85% gate is compared to an independent verdict only. A stage nobody judges is stored `done` at the score it gave itself (`lib/runs/chain.test.ts` pins this), so what stops a weak self-scored stage is the contract and the tag coverage, not the gate.
- A whole run, stage 8 through 27, is walked with a mock model in `lib/runs/chain.test.ts` — no database and no allowance — so the first real call after the allowance returns is the first problem.

## كل مرحلة وأمرها

عشرين مرحلة، كل واحدة لها **أمر مكتوب** في `lib/runs/stage-orders.ts` بيتضاف لنصها اللي الموديل بيقراه: بتاخد إيه · بتطلّع إيه · بترفض إيه · إمتى تتعلّم للمراجعة · إمتى تفشل. ولكل واحدة **فيكستشر** مكتوب بإيد على العقد، و**فيكستشر تاني بيكسر قاعدة واحدة** عشان يتأكد إن الفحص بيشتغل فعلًا (`lib/runs/fixtures.ts` + `stage-contracts.test.ts`). المرحلة اللي مالهاش أمر = مرحلة ناقصة.

| # | الوكيل | بتعمل إيه |
|---|---|---|
| 8 | agent_8 | بحث سوق: حقائق بمصادر، والمجهول بيتكتب ناقص مش بيتخمّن |
| 9 | agent_9 | الجمهور: مين المشتري، بكلامه هو بين تنصيصين |
| 10 | agent_10 | تموضع: تلات مسارات (محافظ · متوازن · هجومي) والمقايضة مكتوبة |
| 11 | agent_24 | حدود البراند: إيه اللي يتقال وإيه الممنوع، وguardrails قابلة للتنفيذ |
| 12 | agent_11 | الرسائل: رسالة واحدة قصيرة بلغة الجمهور، وبلا كلمة ممنوعة |
| 13 | agent_12 | التواصل: مصفوفة قناة × مرحلة رحلة |
| 14 | agent_13 | المحتوى: أعمدة وخطة نشر ورسالة أساسية قصيرة |
| 15 | agent_14 | الكريتيف: أنجلز في جدول ٤ خانات |
| 16 | agent_25 | سكريبت فيديو قصير: مشاهد بالتوقيت، هوك من المكتبة، CTA واحد |
| 17 | agent_27 | العرض: الحزمة والسعر والهامش، وكل رقم من البراند برين |
| 18 | agent_15 | الكوبي: جدول ٧ خانات جاهز للاستخدام |
| 19 | agent_16 | الإعلام: توزيع الميزانية على القنوات والرحلات |
| 20 | agent_17 | صفحة الهبوط: الأقسام + قسم الدفع عند الاستلام |
| 21 | agent_18 | البيع: بلايبوك + مكتبة الاعتراضات + سكربت تأكيد COD |
| 22 | agent_19 | دورة الحياة: تدفقات بشرط خروج ومقياس |
| 23 | agent_20 | التحليل: قرار ← الرقم ومصدره ← الأثر ← إمتى نحكم |
| 24 | agent_21 | الـQA: حكم بالتعارضات، وبلا درجات |
| 25 | agent_22 | النمو: تجربة ← دليل ← مقياس ← عتبة نجاح |
| 26 | agent_23 | المدير: قرار لكل بند (نكمل · نوقف · نعيد · نعتمد) |
| 27 | agent_26 | الناقد: تعارضات مسمّاة + النسخة المعدّلة بالحرف |

## Local development

```bash
npm install
cp .env.example .env.local   # fill Supabase URL + anon key
npm run dev
```

## Schema

See `MIGRATIONS.md`. Apply with the Supabase CLI (`supabase db push`) or by running the migration file against the project's Postgres connection.

## Rules that are code, not promises

- **مفيش مرحلة بتقرا مرحلة جاية بعدها.** جدول «مين بيقرا مين» في `lib/runs/dependencies.ts`، وتست بيقارنه بترتيب التنفيذ ويفشل البناء لو فيه اعتمادية على مرحلة متأخرة. الترتيب نفسه ما اتحركش في ٢٥ ديسمبر لأنه كان سليم أصلاً: حدود البراند (المرحلة ١١) قبل الرسائل (١٢)، والسكريبت (١٦) بعد الأنجلز (١٥) وقبل الكوبي (١٨). اللي اتغيّر إن مرحلة الكريتيف بقت تطلّع **مكتبة هوكات مرقّمة (H-01 …)**، ومرحلة السكريبت بقت تاخد الهوك بالرقم ده — مش بتخترعه.


- Tagged claims: `FACT` / `INFERENCE` / `ASSUMPTION` / `MISSING` on every Brand Brain field, with source and confidence.
- `FACT` without a named source is rejected before write (`lib/brand-brain/rules.ts`).
- History is append-only; every write creates a new version with a diff and a reason.
- Tag promotion to `FACT` requires a human approval row.
- COD calculator is pure code with unit tests (`lib/cod.ts`).

## Environment (created 2026-12-22)

Supabase project `ngxfuixevxvzkibikhub` (Europe), under the account on `mahgobmost+mma@gmail.com`.
Keys live in `.env.local` (git-ignored) and in the Cloudflare Pages build environment, never in the repo.
