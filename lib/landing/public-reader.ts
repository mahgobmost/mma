// The one server-side reader for a public landing page.
//
// A customer opening a link has no session, so the row cannot be read under a member policy — and a
// policy that lets the anonymous key read the table lets anyone list every merchant's pages. The
// answer is to read on the server with the service key, by the id in the link, and return one page.
// Without the key the reader falls back to the anonymous client, which is the behaviour this
// replaced; the migration that closes the anonymous read only lands after this code is live.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";

/** القارئ العام اشتغل بمفتاح `anon` بدل مفتاح الخدمة — علامة للراوتس اللي عايزة تقولها. */
let publicReaderDegraded = false;

/** هل آخر استخدام للقارئ العام كان من غير مفتاح الخدمة؟ */
export function publicReaderIsDegraded(): boolean {
  return publicReaderDegraded;
}

/**
 * The reader, or a refusal that says what is missing.
 *
 * السقوط على مفتاح `anon` كان بيخلي المتجر يقول «مفيش حاجة هنا» بدل ما يقول إن الإعداد ناقص: الـRLS
 * بيمنع `anon` من قراية الصفحة، فالقراية بترجع صفر صفوف — وهيبة غلط بلا أي أثر في اللوج. الرفض الصريح
 * زي `lib/exports/store.ts`، والسبب مكتوب.
 */
export function publicReader() {
  const serviceKey = (process.env.SUPABASE_SERVICE_KEY ?? "").trim();
  if (!serviceKey) {
    // الرفض الصريح كان صح أمنيًا، بس **مش** على حساب المتاجر: لو المفتاح ناقص في بيئة، كل قراية ستور
    // بتقع (صفحة المتجر، الأوردر، التتبّع) — تعطيل كامل مقابل تشخيص. النزول على `anon` رجع، **بس مش في
    // السكوت**: سطر أحمر في اللوج كل مرة، وعلامة على القارئ يقدر أي راوت يقراها ويقولها للمستخدم.
    console.error(
      "[public-reader] service_key_missing: SUPABASE_SERVICE_KEY مش متضبط — القراية نازلة على مفتاح anon، وممكن ترجع صفر صفوف بسبب الـRLS.",
    );
    publicReaderDegraded = true;
    return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  publicReaderDegraded = false;
  return createClient(SUPABASE_URL, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * The writer for a visitor's order.
 *
 * `order_place` is the validator: it recomputes the price from `store_products`/`store_variants`, recomputes
 * the total, and strips admin columns — **but only on the non-privileged branch**. Calling it with the
 * service key skips every one of those checks, which is how a 1 EGP order was accepted against a 250 EGP
 * product. So the write goes out as the public key: the database treats it as a visitor and validates.
 * Reads stay on `publicReader()`.
 */
export function publicWriter() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * عميل التخزين للكتابة: مفتاح الخدمة، سيرفر-سايد، بعد ما الراوت يتأكد من دور المحرّر.
 *
 * العيب المقيس: رفع وحذف وسائط المتجر كانوا بيتعملوا بتوكن المستخدم، والستوريج بيرفض `remove` بتوكن
 * المالك (400) لأن سياسات `storage.objects` مش مكتوبة للنداء المباشر ده. القرار (مين يحق له) في الراوت
 * (`requireEditor`)، والتنفيذ هنا. المفتاح مايتعرضش للمتصفح أبدًا، والعميل ده بيتعمل عشان التخزين بس.
 */
export function storageWriter() {
  const serviceKey = (process.env.SUPABASE_SERVICE_KEY ?? "").trim();
  if (!serviceKey) {
    throw new Error("service_key_missing: SUPABASE_SERVICE_KEY مش متضبط — الكتابة في التخزين مش هتشتغل.");
  }
  return createClient(SUPABASE_URL, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** True when the reader is running with the service key, so a route can say why a page failed. */
export function hasServiceKey(): boolean {
  return Boolean((process.env.SUPABASE_SERVICE_KEY ?? "").trim());
}
