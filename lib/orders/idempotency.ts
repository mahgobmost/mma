// مفاتيح التكرار على الأوردر: مين بيولّدها، إيه اللي بيتعمله hash، وإيه اللي بيحصل لو مش موجودة.
//
// الفخ اللي بيخلّي العمود ميت: العمود والفهرس من غير كود بيبعت مفتاح = كل الصفوف `null`، والفهرس
// الجزئي مش بيمنع حاجة. فالعقد هنا مكتوب بالحرف، واللي بيبعت المفتاح هو الستورفرنت وقت الإرسال:
//
//   ١) صفحة الدفع بتولّد `crypto.randomUUID()` **مرة واحدة** لكل محاولة شراء، وتخزّنه مع الفورم.
//   ٢) أي إعادة إرسال (دبل كليك، شبكة قطعت، المستخدم رجع ودوس تاني) بتبعت **نفس** المفتاح في
//      `x-idempotency-key`.
//   ٣) الشراء الجديد (سلة جديدة أو بعد ما الأوردر اتعمل) بيولّد مفتاح جديد.
//
// **اللي بيتعمله hash هو بصمة الطلب مش المفتاح.** المفتاح مش سر، وتخزينه كما هو هو اللي بيخلّي
// الاستعلام عنه ممكن. البصمة هي اللي بتفرّق بين «نفس الطلب اتبعت تاني» و«نفس المفتاح استخدم لطلب تاني».

/** شكل المفتاح: UUID أو أي توكن ٨–١٢٨ حرف من [A-Za-z0-9_-]. */
const KEY_SHAPE = /^[A-Za-z0-9_-]{8,128}$/;

export type KeyState = { kind: "keyed"; key: string } | { kind: "missing"; reason: string } | { kind: "invalid"; reason: string };

/**
 * قراية المفتاح من الطلب. **مفيش رفض للأوردر**: غياب المفتاح معناه إن العميل مش بيبعت واحد، والأوردر
 * بيمشي وبيتسجل `missing` عشان يبان في العدّ إن العقد مش متطبق — مش يترفض عميل عشان مفتاح ناقص.
 */
export function readIdempotencyKey(header: string | null | undefined): KeyState {
  const raw = String(header ?? "").trim();
  if (!raw) return { kind: "missing", reason: "missing_key" };
  if (!KEY_SHAPE.test(raw)) return { kind: "invalid", reason: "key_shape" };
  return { kind: "keyed", key: raw.toLowerCase() };
}

/** الحقول اللي بتدخل البصمة: نفس الطلب = نفس المنتج والكمية والتليفون والإجمالي والمحافظة والكوبون. */
export type FingerprintFields = {
  productId?: string | null;
  variantId?: string | null;
  quantity?: number | null;
  phone?: string | null;
  total?: number | string | null;
  governorate?: string | null;
  coupon?: string | null;
};

/** التليفون بالشكل الوطني: «+201000000000» و«01000000000» بصمة واحدة (نفس قاعدة `phone_national` في القاعدة). */
export function nationalPhone(phone: string | null | undefined): string {
  const digits = String(phone ?? "").replace(/[^0-9]/g, "");
  return digits.length > 10 && digits.startsWith("20") ? `0${digits.slice(2)}` : digits;
}

function canonical(fields: FingerprintFields): string {
  const phoneDigits = nationalPhone(fields.phone);
  return [
    String(fields.productId ?? ""),
    String(fields.variantId ?? ""),
    String(fields.quantity ?? ""),
    phoneDigits,
    // الإجمالي المجهول في البصمة **فراغ** مش «0.00»: صفر رقم حقيقي، ولو اتحط هنا كان أوردرين مجهولين
    // الإجمالي هيطلعوا نفس البصمة، والفرق الحقيقي بينهم يضيع.
    fields.total === null || fields.total === undefined || !Number.isFinite(Number(fields.total)) ? "" : Number(fields.total).toFixed(2),
    String(fields.governorate ?? "").trim(),
    String(fields.coupon ?? "").trim().toLowerCase(),
  ].join("|");
}

/** SHA-256 على الحقول القانونية — نفس الطلب بيطلع نفس البصمة، وأي فرق حقيقي بيطلع بصمة تانية. */
export async function orderFingerprint(fields: FingerprintFields): Promise<string> {
  const data = new TextEncoder().encode(canonical(fields));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type Verdict =
  | { kind: "new" }
  | { kind: "duplicate"; orderId: string }
  | { kind: "reused_key"; reason: string };

/**
 * القرار لما يكون فيه أوردر بنفس المفتاح:
 * - نفس البصمة → **نفس الطلب**: بترجّع الأوردر الموجود، ومفيش أوردر جديد.
 * - بصمة مختلفة → المفتاح استخدم لطلب تاني: مرفوض بسبب مكتوب (مش أوردر مكرر ولا أوردر جديد).
 * - الأوردر الموجود ملوش بصمة (صف قديم) → بنعامله كإعادة إرسال، لأن الحماية الأهم هي عدم التكرار.
 */
export function idempotencyVerdict(existing: { id: string; fingerprint: string | null } | null, fingerprint: string): Verdict {
  if (!existing) return { kind: "new" };
  if (!existing.fingerprint || existing.fingerprint === fingerprint) return { kind: "duplicate", orderId: existing.id };
  return { kind: "reused_key", reason: "idempotency_key_reused" };
}

/** اللي بيتكتب على الصف: الحالة والمفتاح والبصمة. `missing` بتتسجل، مش بتترفض. */
export function idempotencyColumns(state: KeyState, fingerprint: string | null): {
  idempotency_key: string | null;
  idempotency_status: "keyed" | "missing" | "invalid";
  idempotency_fingerprint: string | null;
} {
  if (state.kind === "keyed") return { idempotency_key: state.key, idempotency_status: "keyed", idempotency_fingerprint: fingerprint };
  return { idempotency_key: null, idempotency_status: state.kind === "invalid" ? "invalid" : "missing", idempotency_fingerprint: null };
}
