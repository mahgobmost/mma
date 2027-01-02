// عملات بسعر صرف ثابت: الرقم اللي التاجر بيكتبه هو اللي بيحوّل السعر، والفلوس بتفضل بالجنيه.
//
// العطل اللي التست ده بيحرسه: المتجر كان بيغيّر **رمز** العملة بس. التاجر يحوّل لدولار، والكارت يقول
// «١٠ $» على منتج سعره ٥٠٠ جنيه. الرقم هو اللي كان غلط، مش الرمز.
//
// والقاعدة التانية اللي بنفس الأهمية: التحويل للعرض بس. سعر الصرف مابيدخلش صف أوردر، ولا بيتخزّن مبلغ
// بعملة تانية في أي عمود.
import { describe, expect, it } from "vitest";
import { convertFromEgp, currencyChoices, isMoney, moneyCode, pickDisplay, POUND } from "./currency";
import { currencyRatesFromFields, parseCurrencyRates, readStoreOptions } from "./store-options";
import { currencyNote, egp, shopMoney } from "./money";

describe("سعر الصرف بيتقرا صح", () => {
  it("خانة برقم = عملة مسعّرة، وخانة فاضية = مش معروضة", () => {
    expect(currencyRatesFromFields({ USD: "50", SAR: "13.3", AED: "" })).toEqual({
      ok: true,
      rates: [
        { code: "USD", rate: 50 },
        { code: "SAR", rate: 13.3 },
      ],
    });
  });

  it("الرقم الغلط بيترفض بالاسم، مش بيتشال في صمت", () => {
    const zero = currencyRatesFromFields({ USD: "0" });
    expect(zero.ok).toBe(false);
    expect(!zero.ok && zero.field).toBe("currencyRates.USD");
    const text = currencyRatesFromFields({ USD: "خمسين" });
    expect(text.ok).toBe(false);
    const huge = currencyRatesFromFields({ USD: "500000" });
    expect(huge.ok).toBe(false);
    const unknown = currencyRatesFromFields({ XXX: "5" });
    expect(unknown.ok).toBe(false);
  });

  it("الجنيه مابيتحفظش بسعر: سعره ١ بالتعريف", () => {
    expect(currencyRatesFromFields({ EGP: "7" })).toEqual({ ok: true, rates: [] });
  });

  it("السطور الغلط في صف محفوظ بيتشالوا، والباقي بيفضل شغال", () => {
    const rates = parseCurrencyRates([
      { code: "USD", rate: 50 },
      { code: "SAR", rate: -1 },
      { code: "AED", rate: 14 },
      { code: "usd", rate: 60 },
      { code: "EGP", rate: 1 },
      { code: "nope", rate: 5 },
    ]);
    expect(rates).toEqual([
      { code: "USD", rate: 50 },
      { code: "AED", rate: 14 },
    ]);
  });
});

describe("التحويل", () => {
  it("بالقسمة على الرقم اللي التاجر كتبه، وبقرشين", () => {
    // دولار = ٥٠ جنيه: ٥٠٠ جنيه = ١٠ دولار بالظبط.
    expect(convertFromEgp(500, { code: "USD", rate: 50 })).toBe(10);
    expect(convertFromEgp(699, { code: "USD", rate: 50 })).toBe(13.98);
    expect(convertFromEgp(1000, { code: "SAR", rate: 13.3 })).toBe(75.19);
  });

  it("الجنيه بيرجع زي ما هو، وسعر غلط مايخلّيش الصفحة تقع", () => {
    expect(convertFromEgp(500, POUND)).toBe(500);
    expect(convertFromEgp(500, { code: "USD", rate: 0 })).toBe(500);
    expect(convertFromEgp(500, null)).toBe(500);
  });

  it("الكتابة بعملة تانية بتحوّل الرقم، وبالجنيه لسه بنفس الشكل", () => {
    expect(egp(500, { code: "USD", rate: 50 })).toContain("10");
    expect(egp(500, { code: "USD", rate: 50 })).toContain("$");
    expect(egp(500, "EGP")).toContain("ج.م");
    expect(egp(null, { code: "USD", rate: 50 })).toBe("—");
  });

  it("الفوتر بيقول السعر اللي الأرقام متحوّلة بيه", () => {
    expect(currencyNote({ code: "USD", rate: 50 })).toContain("50");
    expect(currencyNote("USD")).not.toContain("50");
  });
});

describe("اختيار العملة", () => {
  it("اختيار الزائر بيكسب لو عملته مسعّرة، وإلا عملة المتجر", () => {
    const rates = [{ code: "USD", rate: 50 }];
    expect(pickDisplay("USD", "EGP", rates)).toEqual({ code: "USD", rate: 50 });
    // اختيار مش مسعّر (أو عملة التاجر اتشالت) بيرجع لعملة المتجر، مش لصفحة فاضية.
    expect(pickDisplay("SAR", "EGP", rates)).toEqual(POUND);
    expect(pickDisplay(null, "EGP", rates)).toEqual(POUND);
  });

  it("متجر من غير سعر صرف بيتصرف زي الأول بالحرف: رمز بيتغيّر وأرقام ثابتة", () => {
    expect(pickDisplay(null, "USD", [])).toEqual({ code: "USD", rate: 1 });
    expect(shopMoney("USD", null)).toEqual({ code: "USD", rate: 1 });
    expect(egp(500, shopMoney("USD", null))).toContain("500");
  });

  it("قايمة التبديل: عملة المتجر الأول، وبعدها الجنيه، وبعدها الباقي", () => {
    const choices = currencyChoices("EGP", [{ code: "USD", rate: 50 }, { code: "SAR", rate: 13 }]);
    expect(choices.map((choice) => choice.code)).toEqual(["EGP", "USD", "SAR"]);
  });

  it("البيكسل بياخد كود، مش كائن", () => {
    expect(moneyCode({ code: "USD", rate: 50 })).toBe("USD");
    expect(moneyCode("SAR")).toBe("SAR");
    expect(moneyCode(null)).toBe("EGP");
    expect(isMoney({ code: "USD", rate: 50 })).toBe(true);
    expect(isMoney("USD")).toBe(false);
  });
});

describe("الإعداد المقروء", () => {
  it("أسعار الصرف بتوصل من صف المتجر زي ما اتكتبت", () => {
    const options = readStoreOptions({ currency: "EGP", currencyRates: [{ code: "USD", rate: 50 }] });
    expect(options.currencyRates).toEqual([{ code: "USD", rate: 50 }]);
    // متجر قديم مالوش الحقل: قايمة فاضية، مش خطأ.
    expect(readStoreOptions({ currency: "EGP" }).currencyRates).toEqual([]);
  });
});
