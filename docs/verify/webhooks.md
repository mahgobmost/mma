# الويب هوكس الصادرة — دليل التطبيق والقياس

الميجريشن: `supabase/migrations/webhook_delivery.sql` (**بلا رقم** — الباني بيخصصه)
الرجوع: `supabase/rollbacks/destructive/webhook_delivery_rollback.sql`
الاختبارات: `lib/webhooks/*.test.ts` (٣٤) · `lib/db/webhook-delivery.test.ts` (١٢)
اختبار القبول على قاعدة حقيقية: `SUPABASE_DB_URL=… node scripts/qa-webhooks.mjs` (١٤ فحص، معاملة واحدة و`rollback`)
القياس على Postgres حقيقي: ١٦/١٦ محليًا · ١٤/١٤ لسكربت القبول (نفس السطور تحت)
السر المطلوب على القاعدة: `app.webhook_key` (`docs/ops/settings.md`)

## المسار

1. التاجر بيسجّل endpoint من `POST /api/webhooks` → بيرجع `id` + **السر مرة واحدة**.
2. أوردر جديد على `landing_orders` → تريجر بيكتب صف في `webhook_deliveries` **جوّه نفس المعاملة**،
   لكل endpoint نشط مشترك، بـ`event_id = order:<id>` و`on conflict do nothing`.
3. الكرون (كل ٥ دقايق) بينادي `/api/webhooks/dispatch` → `webhook_claim` (قفل `for update skip locked`)
   → توقيع HMAC-SHA256 على `timestamp.body` → POST → `webhook_record`.
4. المحاولة الأولى فورًا، وبعدها ٦٠ ثانية، وبعدها ٣٠٠، وبعدها `failed`. ٢٠ فشل متتالي = تعطيل تلقائي بسبب مكتوب.
5. `GET /api/webhooks/[id]/deliveries` بيعرض السجل: الحالة، عدد المحاولات، كود الاستجابة، آخر خطأ.

## القياس (Postgres حقيقي — PGlite، مخطط بنفس أعمدة وسياسات الجداول)

| البند | النتيجة |
|---|---|
| `app.webhook_key` مش متظبط | `webhook_key_missing` — الإنشاء فشل، مفيش صف |
| السر في الرد | `whsec_` + ٦٤ hex ✓ · المخزّن **مش** نص صريح ✓ |
| التاجر يقرا `webhook_secrets` | `permission denied` (0 صف) |
| التاجر ينادي `webhook_secret` | `permission denied` |
| العامل (service_role) يفك السر | بيرجع نفس السر ✓ |
| أوردر جديد | صف تسليم واحد، `event_id = order:<uuid>` ✓ |
| نفس الحدث مرتين | **صف واحد** ✓ |
| المحاولة ١ فشلت | إعادة بعد **٦٠ ثانية** ✓ |
| المحاولة ٢ فشلت | إعادة بعد **٣٠٠ ثانية** ✓ |
| المحاولة ٣ فشلت | `failed` بـ`attempts = 3` ✓ |
| نجاح بعد فشل | عدّاد الفشل المتتالي رجع **0** ✓ |
| ٢٠ فشل ورا بعض | `disabled_at` + `disabled_reason` ✓ |
| endpoint متعطّل | الأوردر الجديد مش بيكتب تسليم ليه ✓ |
| **التريجر وقع** (الجدول مش موجود) | **الأوردر اتسجل عادي** ✓ |
| الرجوع | صفر دالة وصفر جدول باقي ✓ |

**اللي اتقاس ببديل:** PGlite مفيهاش pgcrypto، فـ`pgp_sym_encrypt/pgp_sym_decrypt/gen_random_bytes`
اتبدلوا في القياس ببدائل قابلة للعكس — **المسار والحُرّاس** هم اللي اتقاسوا، والتشفير نفسه هو pgcrypto
بتاع القاعدة (مفعّل على الحي حسب `BASELINE.md`). يعني: «السر مش نص صريح» مقيس على البديل، والقيمة
المشفّرة الحقيقية **مش مقيسة من هنا**.

**ومقيس على مستوى الكود:** التوقيع اللي بيتبعت بيتحقق بنفس `verify()` اللي المستقبِل بيستخدمها
(اختبار متقابل WebCrypto ↔ Node crypto) — جسم متغيّر بيترفض، وسر تاني بيرفض.

## اللي **مش** متوصل / مش مقيس

- **الشاشة:** مفيش شاشة UI للـwebhooks بعد (الراوتات كاملة: تسجيل، تشغيل/تعطيل، توليد سر، مسح، سجل، اختبار).
- **الكرون:** السطر اتضاف في `worker.mjs` جوّه الـ`try/catch` بتاع الدورة، ومحتاج `CRON_ENABLED=on` +
  `SUPABASE_SERVICE_KEY` (زي `/api/jobs/tick`). **مش مقيس على الحي.**
- **التوقيت الفعلي:** المحاولات بتتقاس على `now()` في القاعدة؛ اختبار «٦٠ ثم ٣٠٠» اتقاس بفرق
  `next_attempt_at - now()` مش بانتظار حقيقي.
- **OAuth client-credentials:** لسه. القرار متفق عليه (client_id/secret + توكن قصير العمر + scope)،
  والتنفيذ في الدفعة الجاية. authorization-code مؤجّل بقرار المالك.
