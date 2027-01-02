// المفتاح اللي بيعدّي البوابة ويموت على باب الراوت = وهم. الاختبار ده بيثبت الطرف التاني من الطريق:
// مفيش هيدر → رفض مفهوم، والهيدر اللي الميدل وير كتبه → قراية، والصفوف بتطلع بالحقول المعلومة بس.
import { describe, expect, it } from "vitest";
import { KEY_HASH_HEADER, KEY_ORG_HEADER, V1_LIMIT_DEFAULT, V1_LIMIT_MAX, keyedCall, readLimit, shapeOrder, shapeProduct } from "./key-request";

const headers = (entries: Record<string, string>) => new Headers(entries);

describe("طلب بالمفتاح", () => {
  it("من غير الهيدرين → 401، ومفيش قراية", () => {
    const verdict = keyedCall(headers({}));
    expect(verdict.ok).toBe(false);
    if (verdict.ok) throw new Error("unreachable");
    expect(verdict.problem.status).toBe(401);
    expect(verdict.problem.code).toBe("api_key_required");
    // الرسالة بتقول للمستخدم يعمل إيه، مش بس «ممنوع».
    expect(verdict.problem.message).toContain("مفتاح");
  });

  it("هاش من غير منظمة أو منظمة من غير هاش → رفض برضه", () => {
    expect(keyedCall(headers({ [KEY_HASH_HEADER]: "abc" })).ok).toBe(false);
    expect(keyedCall(headers({ [KEY_ORG_HEADER]: "org" })).ok).toBe(false);
    // فاضي/مسافات = مش موجود.
    expect(keyedCall(headers({ [KEY_HASH_HEADER]: "  ", [KEY_ORG_HEADER]: "org" })).ok).toBe(false);
  });

  it("الاتنين موجودين → الطلب بيكمّل بالهاش والمنظمة", () => {
    const verdict = keyedCall(headers({ [KEY_HASH_HEADER]: "h1", [KEY_ORG_HEADER]: "org-1" }));
    expect(verdict).toEqual({ ok: true, call: { hash: "h1", organizationId: "org-1" } });
  });
});

describe("حد الصفوف", () => {
  it("الفاضي والغلط = الافتراضي، والسالب = واحد، والكبير = السقف", () => {
    expect(readLimit(null)).toBe(V1_LIMIT_DEFAULT);
    expect(readLimit("")).toBe(V1_LIMIT_DEFAULT);
    expect(readLimit("abc")).toBe(V1_LIMIT_DEFAULT);
    expect(readLimit("0")).toBe(1);
    expect(readLimit("-5")).toBe(1);
    expect(readLimit("12")).toBe(12);
    expect(readLimit("12.9")).toBe(12);
    expect(readLimit("100000")).toBe(V1_LIMIT_MAX);
  });
});

describe("شكل الصفوف", () => {
  it("الأوردر بيطلع بالحقول المعلومة بس، وعمود جديد مايتسرّبش", () => {
    const shaped = shapeOrder({
      id: "o1",
      order_no: 7,
      status: "new",
      payment_status: "unpaid",
      total: "550.00",
      shipping: 50,
      fee: 0,
      discount: 0,
      currency: "EGP",
      name: "عميل",
      phone: "01012345678",
      governorate: "القاهرة",
      channel: "store",
      created_at: "2027-01-02T14:12:19Z",
      // مش في القايمة: الحقول دي بتتقرا في التطبيق ومش من حق واجهة المفتاح تطلعها.
      notes: "ملاحظة داخلية",
      idempotency_key: "secret",
    });
    expect(shaped.total).toBe(550);
    expect(shaped.number).toBe(7);
    expect(Object.keys(shaped).sort()).toEqual(
      ["channel", "created_at", "currency", "customer", "discount", "fee", "governorate", "id", "number", "payment_status", "phone", "shipping", "status", "total"].sort(),
    );
    expect(JSON.stringify(shaped)).not.toContain("ملاحظة داخلية");
    expect(JSON.stringify(shaped)).not.toContain("secret");
  });

  it("القيم الغايبة بتفضل غايبة، مش صفر", () => {
    const shaped = shapeOrder({ id: "o2", status: "new" });
    expect(shaped.total).toBeNull();
    expect(shaped.number).toBeNull();
    expect(shaped.currency).toBeNull();
    expect(shaped.customer).toBe("");
  });

  it("المنتج بيطلع بالحقول المعلومة، والمخزون الغايب مش صفر", () => {
    const shaped = shapeProduct({ id: "p1", name: "ساعة", price: "500", active: true, internal_note: "x" });
    expect(shaped.price).toBe(500);
    expect(shaped.stock).toBeNull();
    expect(shaped.sale_price).toBeNull();
    expect(JSON.stringify(shaped)).not.toContain("internal_note");
  });
});
