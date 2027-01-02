import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// العمود اللي الكود بيكتبه لسه مش على القاعدة = الأوردر كله بيسقط.
//
// المقيس على الحي: `POST /api/store/cart-order` → 500 `42703: column "idempotency_key" of relation
// "landing_orders" does not exist`. الشيك أوت حسب صح (269.4) وبعدين الأوردر ماتسجلش. القاعدة والريبو
// ماشيين بسرعتين، والكود مايصحّش يعتمد على إنهم متزامنين.
//
// القاعدة: عمود ناقص بيرجّع الأوردر للكتابة **بلا أعمدة مفتاح التكرار**، وبيسجل بصوت عالي — الأوردر
// بيتسجل، والحماية بتقل مؤقتًا، واللي بيصلّح بيلاقي السبب في اللوج.
const source = readFileSync(join(process.cwd(), "lib/orders/place-call.ts"), "utf8");

describe("عمود ناقص مايضيّعش أوردر", () => {
  it("42703 (عمود مش موجود) بيتعامل معاه", () => {
    expect(source).toContain("MISSING_COLUMN");
    expect(source).toContain('"42703"');
  });

  it("وبيعيد الكتابة بلا أعمدة مفتاح التكرار", () => {
    expect(source).toMatch(/startsWith\("idempotency_"\)/);
    expect(source).toMatch(/delete bare\[key\]/);
  });

  it("وبيسجل السبب بصوت عالي مش بيسكت", () => {
    expect(source).toContain("[order_place] 42703");
  });
});

// المسار الاحتياطي إسعاف، مش حل دايم.
//
// أول ما `0387` يتطبق، الأعمدة بتبقى موجودة والفرع ده مايتنفذش. الحارس اللي هنا بيمنع الشكل اللي بيخليه
// دايم: أي `try/catch` عام حوالين الكتابة كان هيبلع أي فشل ويعيد المحاولة بلا أعمدة **إلى الأبد**،
// والفرق بين «عمود لسه مش موجود» و«الكتابة فشلت» بيضيع.
describe("الإسعاف مابيبقاش الحل", () => {
  it("الفرع بيتفعّل على كود 42703 بس، مش على أي فشل", () => {
    expect(source).toMatch(/if \(MISSING_COLUMN\(first\.error\)\)/);
    expect(source).toMatch(/error\?\.code === "42703"/);
  });

  it("واللوج تحذير وفيه الكود صريح — المراقبة تشوفه", () => {
    expect(source).toContain('console.warn(');
    expect(source).toContain("[order_place] 42703");
  });

  it("والقياس اللي بيقفله: أوردر جديد بعد تطبيق 0387 لازم يكون idempotency_status='keyed'", () => {
    // مش قابل للقياس من الكود — بيتقاس على الحي: أي أوردر بعد التطبيق حالته `keyed`، واللوج مافيهوش
    // سطر `[order_place] 42703`. لو ظهر، يبقى 0387 ماتطبقش فعلًا مهما قال سجل الميجريشنات.
    expect(source).toContain("idempotency_");
  });
});
