# تحمّل الطابور + مفتاح التكرار — دليل التطبيق والقياس

الميجريشنات: `supabase/migrations/0388_jobs_reliability.sql` · `supabase/migrations/0387_order_idempotency.sql` (الأرقام من صاحب النظام؛ الـrollback جنب كل ملف)
الرجوع: `supabase/migrations/0388_jobs_reliability.rollback.sql` · `supabase/migrations/0387_order_idempotency.rollback.sql`
التستات: `lib/jobs/reliability.test.ts` (١٥) · `lib/orders/idempotency.test.ts` (١٢) · وتحديث `lib/jobs/queue.test.ts` (حالة النهاية بقت `dead`)

## ١) DLQ (9.2)

- الحالة `dead` + `dead_reason` من مجموعة مقفولة: `attempts_exhausted` · `no_handler` · `payload_invalid` · `replay_limit`
  + `dead_detail` + `dead_at` + `replays`.
- `no_handler` و`payload_invalid` بيموتوا **فورًا** (`classifyFailure` في `lib/jobs/queue.ts`): إعادة محاولة نوع
  مفيش له handler هي ٣ دورات مهدورة.
- الإعادة: `job_requeue_dead(uuid)` بترجّع الصف `queued` بمحاولات صفر و`replays + 1`، وبترفض بعد ٣ إعادات
  (`replay_limit`) وبترفض شغلانة مش ميتة (`job_not_dead`) وشغلانة مش من عضوياته (`not_your_job`).
- العدّاد بيبان في كل دورة: `/api/jobs/tick` بيرجّع `dead` (عدد الـDLQ)، مش صمت.

## ٢) عدالة الطابور (9.4)

- `job_next_fair(p_window_minutes, p_limit)`: **أقل مساحة اشتغلت أولًا** (عدد `done`/`running` في النافذة)،
  وجوّه المساحة الأولوية ثم الأقدم. الاختيار في `/api/jobs/tick` بقى أول صف من الدالة بدل `priority, created_at`.
- **حارس التجويع:** مساحة أقدم شغلانة عندها عدّت **١٠ دقايق** بتقفز الطابور كله — لأن أقل-خدمة لوحده
  بيجمّد مساحة صغيرة للأبد لو الكبيرة عندها شغل باستمرار.

## ٣) Idempotency على الأوردرات (10.6) — **ناقص لحد ما الوصل يدخل**

الطبقة جاهزة ومقيسة، **بس البند مش جاهز**: العمود والفهرس من غير كود بيبعت مفتاح = كل الصفوف `null`،
والفهرس الجزئي مش بيمنع حاجة (نفس غلط الكوبون). **اللي ناقص هو الوصل في راوت الأوردر والستورفرنت.**

**العقد** (`lib/orders/idempotency.ts`):
- الستورفرنت بيولّد `crypto.randomUUID()` **مرة واحدة لكل محاولة شراء**، وبيبعته في `x-idempotency-key`.
  إعادة الإرسال (دبل كليك/شبكة/رجوع) بتبعت نفس المفتاح؛ الشراء الجديد بيعمل مفتاح جديد.
- **اللي بيتعمله hash هو بصمة الطلب** (منتج · نسخة · كمية · تليفون بالشكل الوطني · إجمالي · محافظة · كوبون)
  مش المفتاح — المفتاح مش سر، وتخزينه كما هو هو اللي بيخلّي الاستعلام عنه ممكن.
- **مفتاح غايب مايرفضش أوردر:** الأوردر بيمشي وبيتسجل `idempotency_status = 'missing'` عشان يبان في العدّ
  إن العقد مش متطبق.

**السطرين لصاحب الراوت** (`app/api/store/order/route.ts` · `app/api/store/cart-order/route.ts`) — قبل إنشاء الأوردر:

```ts
const keyState = readIdempotencyKey(request.headers.get("x-idempotency-key"));
const fingerprint = await orderFingerprint({ productId, variantId, quantity, phone, total, governorate, coupon });
if (keyState.kind === "keyed") {
  const found = await sb.rpc("order_by_idempotency", { p_workspace: workspaceId, p_key: keyState.key });
  const verdict = idempotencyVerdict((found.data ?? [])[0] ?? null, fingerprint);
  if (verdict.kind === "duplicate") return NextResponse.json({ ok: true, orderId: verdict.orderId, duplicate: true });
  if (verdict.kind === "reused_key") return NextResponse.json({ ok: false, code: "idempotency_key_reused" }, { status: 409 });
}
```

وعلى الإدخال: `...idempotencyColumns(keyState, fingerprint)` (بيكتب `idempotency_key` و`idempotency_status`
و`idempotency_fingerprint`). وفي الستورفرنت: `crypto.randomUUID()` مرة واحدة مع الفورم.

## القياس (Postgres حقيقي — PGlite، مخطط بنفس الأعمدة والقواعد)

| البند | النتيجة | المصدر |
|---|---|---|
| حالة `dead` مقبولة، وحالة مجهولة مرفوضة | ✓ | `jobs_reliability.sql` (قيد `jobs_status_check`) |
| A عنده ٣٠ شغلانة و B واحدة: الاختيار القديم | **٣٠/٠/٠** — B ماوصلش خالص في ٣٠ دورة | `lib/jobs/reliability.test.ts` («الاختيار القديم بيجوّع») |
| نفس الحالة بالاختيار العادل | **٢٨/١/١**، و B في أول ٣ دورات | نفس الملف + `job_next_fair` |
| حارس التجويع: مساحة مستنية ١٢ دقيقة | بتقفز الطابور ✓ | القياس على القاعدة |
| إعادة من الـDLQ | `queued` + محاولات ٠ + `replays 1` ✓ | القياس على القاعدة |
| إعادة رابعة | `replay_limit` ✓ | القياس على القاعدة |
| نفس المفتاح مرتين | `duplicate key … landing_orders_idempotency_key_idx` ✓ | القياس على القاعدة |
| المفتاح بحروف كبيرة/صغيرة | الدالة بترجّع نفس الأوردر (تطبيع) ✓ | القياس على القاعدة |
| نفس المفتاح في مساحة تانية | مسموح (الفهرس لكل مساحة) ✓ | القياس على القاعدة |
| عضو مساحة أ يسأل بمفتاح مساحة ب | **٠ صف** (RLS) ✓ | القياس على القاعدة |
| أوردر بلا مفتاح | بيدخل و`missing` ✓ | القياس على القاعدة |
| الرجوع | صفر عمود وصفر دالة باقيين ✓ | القياس على القاعدة |

## اللي مش مقيس / مش موجود

- **وصل الراوت والستورفرنت** (فوق): البند **ناقص** لحد ما يدخلوا.
- **الحي:** الميجريشنات لسه مااتطبقتش، وكل الأرقام فوق من قاعدة محلية.
- **شاشة للـDLQ:** مفيش؛ العدّاد في رد الـtick، والإعادة عن طريق `job_requeue_dead` (مفيش زرار).
- **`replays` مش بيتصفّر** بعد نجاح الإعادة — مقصود: عدّاد تاريخي، والسقف عليه.
