// السلة اللي اتبعتت: حالة «متروكة» بعد مهلة، ووقت، ومبلغ — على شاشة السلال.
//
// اللي كان ناقص: السلة بتتسجل، والشاشة بتعرضها، ومفيش حاجة بتقول إن العميلة **سابتها**. كل الصفوف كانت
// شكل واحد: سلة عمرها ٣ ثواني وسلة عمرها ٣ أيام. التاجر بيكلم مين؟ والشاشة كانت بتعرض الأسعار بلا
// إجمالي، فمش عارف قيمة اللي ضاع.
//
// اللي اتضاف:
//   * `checkout_started_at` — أول لحظة وصلت فيها العميلة لخطوة البيانات (دالة `cart_checkout_started`).
//   * `cartStatus()` — «متروكة» محسوبة من آخر زيارة مقابل مهلة التاجر، مش عمود بيتقلب بشغل خلفي.
//   * `/carts` — شارة الحالة، تاريخ آخر زيارة، مبلغ البضاعة، وعدد وقيمة السلال المتروكة.
//   * **مفيش إرسال للعميل**: القناة مش موجودة (BLOCKED). اللي في الشاشة لينك واتساب بيفتحه التاجر بنفسه
//     من رقمه — إرسال يدوي من التاجر، مش رسالة بتبعتها الشاشة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { abandonedAfterMinutes, cartStatus, cartStatusLabel, DEFAULT_ABANDONED_AFTER_MINUTES, readCartsSettings } from "./cart-status";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const now = Date.parse("2027-01-02T12:00:00Z");
const minutesAgo = (minutes: number) => new Date(now - minutes * 60000).toISOString();

describe("الحالة محسوبة من الوقت", () => {
  it("سلة لسه بتتبني = مفتوحة، وسلة عدّت المهلة = متروكة", () => {
    const lines = [{ productId: "p1", qty: 1 }];
    expect(cartStatus({ lines, lastSeenAt: minutesAgo(5) }, now, 30)).toBe("live");
    expect(cartStatus({ lines, lastSeenAt: minutesAgo(31) }, now, 30)).toBe("abandoned");
    // على الحد بالظبط = متروكة (المقارنة بـ>=، مش >): المهلة اللي التاجر كتبها هي آخر لحظة «مفتوحة».
    expect(cartStatus({ lines, lastSeenAt: minutesAgo(30) }, now, 30)).toBe("abandoned");
  });

  it("سلة رجعت أوردر مش متروكة، وسلة فاضية مش سلة", () => {
    expect(cartStatus({ lines: [{ productId: "p1", qty: 1 }], recoveredOrderId: "order-1", lastSeenAt: minutesAgo(999) }, now, 30)).toBe("recovered");
    expect(cartStatus({ lines: [], lastSeenAt: minutesAgo(999) }, now, 30)).toBe("empty");
  });

  it("وقت مش مقروء بيتحسب متروك، والشاشة بتقول إن الوقت مش معروف", () => {
    expect(cartStatus({ lines: [{ productId: "p1", qty: 1 }], lastSeenAt: null }, now, 30)).toBe("abandoned");
    expect(read("app/carts/page.tsx")).toContain("وقت مش معروف");
  });

  it("الكلمة اللي التاجر بيقراها", () => {
    expect(cartStatusLabel("abandoned")).toBe("متروكة");
    expect(cartStatusLabel("live")).toBe("مفتوحة");
    expect(cartStatusLabel("recovered")).toBe("رجعت أوردر");
  });

  it("المهلة من إعداد المتجر، والافتراضي ٣٠، والرقم الغلط بيرجع للافتراضي", () => {
    expect(DEFAULT_ABANDONED_AFTER_MINUTES).toBe(30);
    expect(abandonedAfterMinutes(90)).toBe(90);
    expect(abandonedAfterMinutes("15")).toBe(15);
    expect(abandonedAfterMinutes(0)).toBe(30);
    expect(abandonedAfterMinutes(-5)).toBe(30);
    expect(abandonedAfterMinutes("")).toBe(30);
    expect(readCartsSettings({ carts: { abandonedAfterMinutes: 45 } })).toBe(45);
    expect(readCartsSettings({})).toBeNull();
  });
});

describe("بداية الدفع بتتسجل", () => {
  it("الشاشة بتبعت «بدأت الدفع» أول ما العميلة تدخل خطوة البيانات", () => {
    const cart = read("components/store/cart-client.tsx");
    expect(cart).toContain("saveCart(slug, lines, phone, step >= 2)");
  });

  it("والراوت بينده الدالة اللي بتكتب أول لحظة، ومابيوقّفش السلة لو فشلت", () => {
    const route = read("app/api/store/cart/route.ts");
    expect(route).toContain('rpc("cart_checkout_started"');
    // الفشل بيتسجل في اللوج وبيتكمل: السلة اتحفظت، والخبر الناقص مش سبب يمنع شراء.
    expect(route).toContain('console.error("store/cart: checkout start not written"');
    // والكتابة مش من المتصفح: العميلة بتكتب توكنها، والقاعدة بتتحقق من المتجر والمساحة.
    expect(read("supabase/migrations/0385_cart_checkout_started.sql")).toContain("security definer");
  });
});

describe("شاشة السلال بتقول الحالة والوقت والمبلغ", () => {
  const page = read("app/carts/page.tsx");

  it("بتستعمل نفس الدالة، وبتعرض شارة الحالة", () => {
    expect(page).toContain("cartStatus({");
    expect(page).toContain("cartStatusLabel(status)");
  });

  it("وبتعرض عدد وقيمة السلال المتروكة", () => {
    expect(page).toContain("const abandoned = carts.filter((cart) => statusOf(cart) === \"abandoned\")");
    expect(page).toContain("قيمة السلال المتروكة");
  });

  it("والمهلة بتتقرا من إعداد كل متجر، مش رقم ثابت في الشاشة", () => {
    expect(page).toContain("readCartsSettings(page.body?.options)");
    expect(page).toContain("abandonedAfterMinutes(");
  });
});

describe("مفيش إرسال للعميل", () => {
  it("الشاشة والراوت مابيبعتوش رسالة: القناة مش موجودة (BLOCKED)", () => {
    for (const path of ["app/carts/page.tsx", "app/api/store/cart/route.ts", "lib/store/cart-capture.ts"]) {
      const source = read(path);
      expect(source, `${path}: مفيش إرسال تلقائي`).not.toMatch(/outbox|sendWhatsApp|notify_|notifications\/insert|graph\.facebook|api\.whatsapp/);
    }
  });

  it("واللينك اللي في الشاشة بيفتحه التاجر بنفسه من رقمه — مش رسالة بتبعتها الشاشة", () => {
    expect(read("app/carts/page.tsx")).toContain("https://wa.me/");
  });
});
