# دليل الاسترجاع — Brandmind (Supabase `ngxfuixevxvzkibikhub`)

اتكتب من تجربة استرجاع فعلية على قاعدة `restore_test` (٢ يناير ٢٠٢٧)، مش من قراءة.

## ١) ترتيب الاسترجاع إلزامي: سكيما → بيانات → قيود/فهارس/triggers

```bash
pg_restore -d <target> --section=pre-data  -j 8 --no-owner --no-privileges backup.dump
pg_restore -d <target> -L <data-list>      --no-owner --no-privileges backup.dump   # كل TABLE DATA
pg_restore -d <target> --section=post-data -j 8 --no-owner --no-privileges backup.dump
```

**ليه:** لو الـtriggers اتعملت قبل تحميل البيانات، `audit_row_change` بيشتغل على كل صف وبيتكتب
سجل تدقيق مزيّف. حصل فعلًا: ٣٤ خطأ أثناء التحميل. بالترتيب الصح: `audit_log` نزل **209,433 صف
بالظبط** زي الـdump، وما زادش ولا صف بعد التحميل.

## ٢) جداول `auth` الفرعية

`auth.users` نزل 45/45. لكن `identities` · `sessions` · `refresh_tokens` · `mfa_amr_claims` ·
`one_time_tokens` فشلت لما التحميل اتقسّم على دفعات (ترتيب الـFK مش مضمون جوه الدفعة).
**الحل:** استرجاع بأمر واحد للـ`auth` كله، أو حمّل `auth.users` الأول وبعده الباقي.

## ٣) أخطاء متوقعة عند الاسترجاع على قاعدة تانية (مش أعطال)

| الرسالة | السبب |
|---|---|
| `permission denied for table secrets` | `vault.secrets` — ممنوع على دور الاسترجاع، والأسرار بتتعاد يدويًا |
| `schema "cron" does not exist` | امتداد `pg_cron` مش متثبّت في القاعدة الهدف |
| `can only create extension in database postgres` | دوال `realtime` بتتعمل في قاعدة `postgres` بس |
| `tuple concurrently updated` | ضجيج معروف من `-j 8` على نفس جدول الكتالوج، بيتجاهل |

## ٤) قياس النجاح

قارن أعداد كل جدول في القاعدة المستعادة مع الحي **عند حد الـdump** (أكبر `created_at`/`at`
في المستعادة) — مش مع الحي دلوقتي، لأن الجداول الحيّة بتزيد.
آخر قياس: **102/102 جدول مطابق** · الفهارس 392/392 · الـtriggers 103.

## ٥) النسخ الاحتياطي

```bash
pg_dump -Fc -Z1 -f backup.dump postgres   # ≈95 ثانية · ≈45.7 MB
pg_restore -l backup.dump | grep -c 'TABLE DATA'   # 145
```

## ٦) `audit_log` append-only

- `forbid_audit_mutation` بيمنع UPDATE/DELETE (حتى لـ`service_role`).
- `0356` شال `TRUNCATE` من `service_role` و`DELETE` من `authenticated`.
- أي تعديل جاي من راوت بمفتاح الخدمة لازم يمرّر `actor_id` من التوكن، وإلا الصف بيتكتب بلا فاعل.

## مراجعة أمنية قبل التنفيذ (2027-01-02)

في مراجعة سكربت تجربة الاسترجاع، اتلقط إن ملف SQL المؤقت المفكوك ممكن يفضل في `/tmp` عند الخروج المبكر في بعض المسارات، وإن `--tolerate` كان واسعًا ويعتبر أخطاء `already exists` و`tuple concurrently updated` أخطاءً مقبولة، ما قد يخفي فشلًا غير متوقع. اتصلح المسار بتنظيف موحّد عند `exit` و`SIGINT` و`SIGTERM`، وقُصرت الأخطاء المقبولة على النص الحرفي للأنماط الثلاثة المتوقعة فقط، واتضاف رفض قاعدة الهدف إذا كان فيها أي جدول في `public`. وبحسب إفادة مؤلف السكربت، اختُبر على ثلاثة مسارات فشل فعلية (فشل اتصال، ملف ليس SQL، وملف غير مضغوط)، ولم يترك أي ملف مؤقت.

## ٧) التدريب المحلي المتكرر — `scripts/restore-drill.sh`

الاسترجاع اللي بيتجرّب مرة واحدة بإيد مش استرجاع. التدريب بقى **محلي ومتكرر، ومش محتاج أي قاعدة خارجية
ولا أي سر**: السكربت بيعمل سيرفر مؤقت من بيناريز **PostgreSQL 17**، بيرجّع الدامب فيه، بيقيس الأرقام،
وبيقفل السيرفر ويمسح كل حاجة — في كل مسار خروج (`EXIT` · `INT` · `TERM`).

```bash
scripts/restore-drill.sh --dump backup.dump.gz --json
```

**ليه 17 بالظبط:** الدامب متعمل بـ17، وPG16 بيرفضه بـ`unrecognized configuration parameter "transaction_timeout"`.
السكربت بيفحص الإصدار وبيرجع «بيئة ناقصة» بدل ما يفشل فشل مضلّل.

**الأرقام المرجعية** (اللي التدريب بيتقارن بيها، وأي فرق = تدريب فاشل):

| القياس | الرقم |
|---|---|
| جداول `public` | 102 |
| جداول `auth` | 27 |
| `auth.users` | 45 |
| `audit_log` | 209,598 |
| `landing_orders` | 102,682 |

`audit_log` هنا 209,598 مش 209,433: ده رقم التدريب الحالي، والفرق هو اللي القاعدة كتبته بعده. المقارنة
بتتم مع الأرقام اللي فوق، ولما تتغيّر بتتغيّر في مكان واحد (`scripts/restore-drill.sh`) والوثيقة معاها.

**الحارس:** `node scripts/restore-drill-check.mjs` بيفشل لو الأرقام في السكربت والوثيقة اختلفوا، أو لو
الـ`trap`/القفل/المسح اتشالوا من السكربت، أو لو مفتاح ناقص في JSON التقرير.
