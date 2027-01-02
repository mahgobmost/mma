// العميل مابيشوفش أكواد داخلية. اتقاس على الحي: «`discount_exceeds_coupon` الكوبون BARKA10 قيمته
// 38.50 والمطلوب خصمه 39.00» ظهر في شاشة السلة — ده تشخيص للتاجر، والعميل بيقرا كود إنجليزي في متجر عربي.
//
// القاعدة: كل كود رفض ليه جملة عربية، وأي نص تقني جاي من السيرفر بيستبدل بالجملة العامة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REFUSAL_MESSAGES, looksTechnical, refusalMessage } from "./refusal-message";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("الرسالة اللي العميل بيقراها", () => {
  it("كل الجمل المعروفة عربية ونضيفة", () => {
    for (const [code, message] of Object.entries(REFUSAL_MESSAGES)) {
      expect(message, code).toMatch(/[\u0600-\u06FF]/);
      expect(looksTechnical(message), `${code}: ${message}`).toBe(false);
    }
  });

  it("نص السيرفر التقني بيستبدل بالجملة العامة", () => {
    const fallback = "مش عارفين نسجّل الأوردر دلوقتي — جرّب تاني.";
    expect(refusalMessage("whatever", "discount_exceeds_coupon: الكوبون BARKA10 قيمته 38.50", fallback)).toBe(fallback);
    expect(refusalMessage("whatever", "42501", fallback)).toBe(fallback);
    expect(refusalMessage("whatever", "column \"fee\" does not exist", fallback)).toBe(fallback);
    // وجملة عربية عادية بتعدّي زي ما هي.
    expect(refusalMessage("whatever", "الشحن مش متاح للمحافظة دي.", fallback)).toBe("الشحن مش متاح للمحافظة دي.");
  });

  it("الكوبون والتقريب عندهم جملة، مش كود", () => {
    expect(REFUSAL_MESSAGES.coupon_rounding).toBeTruthy();
    expect(REFUSAL_MESSAGES.order_refused_by_policy).toBeTruthy();
  });

  it("راوت الأوردر مابيبعتش نص تقني في message", () => {
    const route = read("app/api/store/cart-order/route.ts");
    // كل الرفض بيروح بـ`fail(...)` بجملة عربية؛ النص الخام بيمشي في `detail` بس.
    const messages = [...route.matchAll(/fail\(\s*\d{3},\s*"[^"]+",\s*"([^"]*)"/g)].map((match) => match[1] ?? "");
    expect(messages.length).toBeGreaterThan(3);
    for (const message of messages) {
      expect(looksTechnical(message), message).toBe(false);
    }
  });
});
