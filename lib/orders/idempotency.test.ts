import { describe, expect, it } from "vitest";
import { idempotencyColumns, idempotencyVerdict, orderFingerprint, readIdempotencyKey } from "./idempotency";

// العقد اللي بيخلّي العمود حيّ: مين بيبعت المفتاح، إيه اللي بيتعمله hash، وإيه اللي بيحصل لو مش موجود.
describe("قراية المفتاح", () => {
  it("UUID عادي بيعدّي وبيتطبّع لحروف صغيرة", () => {
    const state = readIdempotencyKey("A1B2C3D4-E5F6-7890-ABCD-EF0123456789");
    expect(state).toEqual({ kind: "keyed", key: "a1b2c3d4-e5f6-7890-abcd-ef0123456789" });
  });

  it("غايب = missing مش رفض", () => {
    expect(readIdempotencyKey(null)).toEqual({ kind: "missing", reason: "missing_key" });
    expect(readIdempotencyKey("   ")).toEqual({ kind: "missing", reason: "missing_key" });
  });

  it("شكل غلط (قصير/رموز) = invalid، والأوردر بيمشي", () => {
    expect(readIdempotencyKey("abc")).toEqual({ kind: "invalid", reason: "key_shape" });
    expect(readIdempotencyKey("ключ-12345678")).toMatchObject({ kind: "invalid" });
    const columns = idempotencyColumns({ kind: "invalid", reason: "key_shape" }, null);
    expect(columns).toEqual({ idempotency_key: null, idempotency_status: "invalid", idempotency_fingerprint: null });
  });
});

describe("البصمة", () => {
  const fields = { productId: "p1", quantity: 1, phone: "+201000000000", total: 500, governorate: "القاهرة" };

  it("نفس الطلب = نفس البصمة حتى لو التليفون اتكتب بشكل تاني", async () => {
    const a = await orderFingerprint(fields);
    const b = await orderFingerprint({ ...fields, phone: "01000000000" });
    expect(a).toBe(b);
  });

  it("أي فرق حقيقي = بصمة تانية", async () => {
    const base = await orderFingerprint(fields);
    expect(await orderFingerprint({ ...fields, quantity: 2 })).not.toBe(base);
    expect(await orderFingerprint({ ...fields, total: 501 })).not.toBe(base);
    expect(await orderFingerprint({ ...fields, governorate: "الجيزة" })).not.toBe(base);
  });

  it("السعر بيتقرا كرقم: 500 و«500.00» بصمة واحدة", async () => {
    expect(await orderFingerprint({ ...fields, total: "500.00" })).toBe(await orderFingerprint(fields));
  });
});

describe("القرار", () => {
  it("مفيش أوردر بنفس المفتاح → جديد", () => {
    expect(idempotencyVerdict(null, "fp")).toEqual({ kind: "new" });
  });

  it("نفس المفتاح ونفس البصمة → إعادة إرسال، بيرجّع الأوردر الموجود", () => {
    expect(idempotencyVerdict({ id: "o1", fingerprint: "fp" }, "fp")).toEqual({ kind: "duplicate", orderId: "o1" });
  });

  it("نفس المفتاح وبصمة مختلفة → المفتاح استخدم لطلب تاني، مرفوض بسبب", () => {
    expect(idempotencyVerdict({ id: "o1", fingerprint: "fp" }, "other")).toEqual({ kind: "reused_key", reason: "idempotency_key_reused" });
  });

  it("صف قديم بلا بصمة → إعادة إرسال (الحماية الأهم: مفيش أوردر مكرر)", () => {
    expect(idempotencyVerdict({ id: "o1", fingerprint: null }, "fp")).toEqual({ kind: "duplicate", orderId: "o1" });
  });
});

describe("الأعمدة اللي بتتكتب", () => {
  it("مفتاح موجود → keyed + بصمة", () => {
    expect(idempotencyColumns({ kind: "keyed", key: "k1" }, "fp")).toEqual({ idempotency_key: "k1", idempotency_status: "keyed", idempotency_fingerprint: "fp" });
  });

  it("مفتاح غايب → missing، والأوردر بيمشي", () => {
    expect(idempotencyColumns({ kind: "missing", reason: "missing_key" }, null)).toEqual({ idempotency_key: null, idempotency_status: "missing", idempotency_fingerprint: null });
  });
});
