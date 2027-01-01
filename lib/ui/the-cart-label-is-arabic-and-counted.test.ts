// زرار السلة كان بيقول «Cart» و«1 items in the cart»: إنجليزي في واجهة عربية، وجمع غلط على واحد.
// الاسم ده هو اللي قارئ الشاشة بينطقه لوحده — لو غلط، الزرار مش موجود بالنسبة للي بيسمع.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cartLabel } from "./cart-label";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("اسم زرار السلة", () => {
  it("عربي في كل عدد، والجمع بيتبع الرقم", () => {
    expect(cartLabel(0)).toBe("السلة فاضية");
    expect(cartLabel(1)).toBe("عنصر واحد في السلة");
    expect(cartLabel(2)).toBe("عنصرين في السلة");
    // الأرقام في الواجهة لاتينية (٠-٩ مش ٠-٩ عربي-هندي): `toArabicDigits` بتحوّل للاتيني وبتجمّع الآلاف.
    expect(cartLabel(3)).toBe("3 عناصر في السلة");
    expect(cartLabel(10)).toBe("10 عناصر في السلة");
    expect(cartLabel(11)).toBe("11 عنصر في السلة");
    expect(cartLabel(120)).toBe("120 عنصر في السلة");
  });

  it("ومفيش حرف لاتيني في أي حالة", () => {
    for (const count of [0, 1, 2, 3, 10, 11, 120, -5, Number.NaN]) {
      expect(/[A-Za-z]/.test(cartLabel(count)), String(count)).toBe(false);
    }
  });

  it("والزرار بيستعملها بدل النص الإنجليزي", () => {
    const header = read("components/store/header-client.tsx");
    expect(header).toContain("aria-label={cartLabel(count)}");
    expect(header).not.toContain("items in the cart");
  });
});

describe("بوابة اللغة بتشوف اللي بيتقال للناس", () => {
  const script = read("scripts/english-check.mjs");

  it("بتقرا lib/ — مكان النص قبل ما الشاشة تطبعه", () => {
    expect(script).toContain('const ROOTS = ["app", "components", "lib"]');
  });

  it("وبتشوف aria-label واللي زيها، لأن الاسم ده كوبي بيتقال بصوت", () => {
    expect(script).toContain("aria-label|aria-description|aria-roledescription");
  });

  it("وبتشيل `${…}` قبل ما تحكم، عشان القيمة مش جملة", () => {
    expect(script).toContain('replace(/\\$\\{[^}]*\\}/g, " ")');
  });

  it("والكومنت مش كوبي", () => {
    expect(script).toContain("A comment is not copy");
  });

  it("والبوابة نفسها نضيفة على الشجرة دي", () => {
    // لو الشجرة رجعت فيها نص إنجليزي، السكربت بيرجع بكود فشل — والتست ده بيلقطه قبل الدفع.
    expect(() => execFileSync("node", ["scripts/english-check.mjs", "--strict"], { stdio: "pipe" })).not.toThrow();
  });
});
