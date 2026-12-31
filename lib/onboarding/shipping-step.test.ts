// دليل البداية كان بيقول «جاهز» على متجر بيترفض فيه كل أوردر.
//
// الخطوات كانت أربعة: متجر · منتج · ثيم · أوردر تجريبي. مفيش شحن، فالتاجر يوصل لآخر خطوة والمتجر بيقوله
// «مش بنوصّل لـالقاهرة» على كل أوردر. الشحن مش تفصيلة في متجر توصيل: هو الشرط اللي بيفتح البيع.
import { describe, expect, it } from "vitest";
import { EMPTY_STORE_PATH, storePathDone, storeSteps, nextStoreStep, type StorePath } from "./store-path";

const ready: StorePath = { store: true, products: 2, shipping: 27, theme: true, orders: 1 };

describe("خطوة الشحن في دليل البداية", () => {
  it("الخطوة موجودة وبتتقرا من الأسعار المسجّلة", () => {
    const steps = storeSteps(ready);
    expect(steps.map((step) => step.key)).toEqual(["store", "product", "shipping", "theme", "order"]);
    const shipping = steps.find((step) => step.key === "shipping");
    expect(shipping?.done).toBe(true);
    expect(shipping?.href).toBe("/shipping");
  });

  it("متجر من غير سعر شحن مش «جاهز»، والخطوة اللي بعده هي الشحن", () => {
    expect(storePathDone({ ...ready, shipping: 0 })).toBe(false);
    const next = nextStoreStep({ ...ready, shipping: 0 });
    expect(next?.key).toBe("shipping");
    expect(next?.detail).toContain("هتترفض");
  });

  it("الدليل الفاضي مش جاهز، وترتيب الخطوات مالوش فراغات", () => {
    expect(storePathDone(EMPTY_STORE_PATH)).toBe(false);
    expect(nextStoreStep(EMPTY_STORE_PATH)?.key).toBe("store");
    expect(storeSteps(EMPTY_STORE_PATH).length).toBe(5);
  });
});
