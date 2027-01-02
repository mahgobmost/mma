// بوابة مفتاح التكرار: نفس الطلب اتبعت مرتين = أوردر واحد.
//
// العقد في `lib/orders/idempotency.ts`، والعمود والفهرس والدالة في `0387`. الفخ اللي الملف ده بيقفله:
// العمود لوحده مش بيمنع حاجة — لو الراوت مش بيبعت مفتاح، كل الصفوف `null` والفهرس الجزئي مابيشوفش
// حاجة. عشان كده البوابة بتتنادى من التلات مسارات بنفس الشكل، مش سطر في كل واحد بطريقته.
//
// الترتيب: اقرا المفتاح → احسب البصمة → اسأل القاعدة → قرّر → اكتب. والكتابة نفسها محمية بالفهرس
// الفريد، فالطلبين المتزامنين بنفس المفتاح مايخلقوش أوردرين حتى لو الاتنين عدّوا من السؤال.
import {
  idempotencyColumns,
  idempotencyVerdict,
  orderFingerprint,
  readIdempotencyKey,
  type FingerprintFields,
} from "./idempotency";

export type GateResult =
  | { kind: "proceed"; columns: ReturnType<typeof idempotencyColumns> }
  | { kind: "duplicate"; orderId: string; orderNo: string | null }
  | { kind: "reused" };

export async function idempotencyGate(args: {
  header: string | null | undefined;
  workspaceId: string;
  fields: FingerprintFields;
  /** `order_by_idempotency(p_workspace, p_key)` — دالة القاعدة، مش استعلام مكتوب هنا. */
  lookup: (workspaceId: string, key: string) => PromiseLike<{ data: unknown; error: unknown }>;
  /** رقم الأوردر اللي العميل هيقراه لو ده إعادة إرسال. */
  readOrderNo: (orderId: string) => PromiseLike<{ data: unknown; error: unknown }>;
}): Promise<GateResult> {
  const state = readIdempotencyKey(args.header);
  // مفتاح غايب أو مش صالح مايرفضش أوردر: بيتسجل على الصف (`missing`/`invalid`) عشان يبان في العدّ
  // إن العقد مش متطبق على مسار معيّن. الرفض هنا كان هيحوّل عيب في الواجهة لخسارة بيعة.
  if (state.kind !== "keyed") return { kind: "proceed", columns: idempotencyColumns(state, null) };

  const fingerprint = await orderFingerprint(args.fields);
  const found = await args.lookup(args.workspaceId, state.key);
  // قراية فشلت = مش عارفين. بنكمّل، والفهرس الفريد هو اللي بيمنع التكرار لو المفتاح موجود فعلًا.
  if (found.error) {
    if (typeof console !== "undefined") console.warn("[idempotency] lookup failed, relying on the unique index", found.error);
    return { kind: "proceed", columns: idempotencyColumns(state, fingerprint) };
  }
  const rows = Array.isArray(found.data) ? found.data : found.data ? [found.data] : [];
  const existing = (rows[0] ?? null) as { id: string; idempotency_fingerprint: string | null } | null;
  const verdict = idempotencyVerdict(existing ? { id: existing.id, fingerprint: existing.idempotency_fingerprint } : null, fingerprint);
  if (verdict.kind === "reused_key") return { kind: "reused" };
  if (verdict.kind === "duplicate") {
    const read = await args.readOrderNo(verdict.orderId);
    const row = (read.data ?? null) as { order_no?: string | number | null } | null;
    const orderNo = row && row.order_no !== null && row.order_no !== undefined ? String(row.order_no) : null;
    return { kind: "duplicate", orderId: verdict.orderId, orderNo };
  }
  return { kind: "proceed", columns: idempotencyColumns(state, fingerprint) };
}
