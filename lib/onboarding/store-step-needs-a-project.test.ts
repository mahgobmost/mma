// «إنشاء متجر» في الداشبورد كان بيودّي على مكان مسدود.
//
// الخطوة الأولى في دليل المتجر كانت بتودّي على `/pages`، واللي بيبني الصفحة جوه مشروع: مساحة مافيهاش
// مشروع بتاخد «مفيش مشروع في المساحة — اعمل مشروع الأول». يعني أول زرار في الرحلة بيوصل لطريق مقفول
// وبيقول للتاجر يبدأ من مكان تاني. دلوقتي، ومساحة مافيهاش مشروع، الزرار بيودّي على إنشاء مشروع
// والخطوة بتقول السبب.
import { describe, expect, it } from "vitest";
import { EMPTY_STORE_PATH, nextStoreStep, storeSteps, type StorePath } from "./store-path";

const withProject: StorePath = { store: false, products: 0, shipping: 0, theme: false, orders: 0, projects: 2 };

describe("الخطوة الأولى في دليل المتجر", () => {
  it("مساحة بلا مشروع: الزرار بيودّي على إنشاء مشروع، والخطوة بتقول السبب", () => {
    const store = storeSteps({ ...withProject, projects: 0 }).find((step) => step.key === "store");
    expect(store?.href).toBe("/projects/new");
    expect(store?.detail).toContain("مشروع");
  });

  it("وفيه مشروع: بيودّي على محرر الصفحات زي الأول", () => {
    const store = storeSteps(withProject).find((step) => step.key === "store");
    expect(store?.href).toBe("/pages");
  });

  it("الدليل الفاضي بيقف عند نفس النقطة، وعدد الخطوات مابيتغيّرش", () => {
    expect(nextStoreStep(EMPTY_STORE_PATH)?.key).toBe("store");
    expect(nextStoreStep(EMPTY_STORE_PATH)?.href).toBe("/projects/new");
    expect(storeSteps(EMPTY_STORE_PATH).length).toBe(5);
  });

  it("اللي مش قارئ عدد المشاريع مايتعاملش كأنه صفر", () => {
    const unknown: StorePath = { store: false, products: 0, shipping: 0, theme: false, orders: 0 };
    expect(storeSteps(unknown).find((step) => step.key === "store")?.href).toBe("/pages");
  });
});
