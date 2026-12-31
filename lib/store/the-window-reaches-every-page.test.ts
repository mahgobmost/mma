// Nine store pages each passed `returnsDays` to the header by hand, and six forgot.
//
// The promise strip said «استرجاع خلال 14 يوم» on the home page and said nothing on the cart, the policy
// pages or the tracking form — the same header, two different shops. The fix is not nine more passes: the
// frame reads the window itself, so a tenth page cannot forget what it never had to carry.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("مدة الاسترجاع بتوصل كل صفحة بتستخدم الهيدر", () => {
  it("الإطار بيقراها بنفسه لما الصفحة ماتبعتش", () => {
    const frame = read("components/store/frame.tsx");
    expect(frame).toContain("storeReturnsDays");
    expect(frame).toContain("returnsDays ?? (await storeReturnsDays(slug))");
    // والهيدر والفوتر التانيين بياخدوها.
    expect(frame.match(/returnsDays=\{returnsDays \?\? \(await storeReturnsDays\(slug\)\)\}/g)?.length).toBe(2);
  });

  it("القراية واحدة ومكتوبة في مكان واحد", () => {
    const page = read("lib/store/page.ts");
    expect(page).toContain("export async function storeReturnsDays");
    expect(page).toContain("body?.options?.returnsDays");
  });

  it("صفحة السياسة بتبعت المدة للشريط وبتشتق السطر في نصها", () => {
    const policy = read("app/s/[slug]/policies/[key]/page.tsx");
    expect(policy).toContain("returnsDays={store.body?.options?.returnsDays ?? null}");
    expect(policy).toContain("policyText(key, store.body.policies, storeName, store.body?.options?.returnsDays ?? null)");
  });

  it("سياسة مكتوبة بإيد من غير رقم + إعداد بيقول 14 → السطر المشتق بيظهر", async () => {
    const { policyText } = await import("./policies");
    const written = { returns: "بنقبل الاسترجاع لو المنتج بحالته." };
    expect(policyText("returns", written, "متجري", 14)).toContain("الاسترجاع خلال 14 يوم من الاستلام");
    // ومن غير إعداد، مفيش وعد مخترع.
    expect(policyText("returns", written, "متجري", null)).toBe("بنقبل الاسترجاع لو المنتج بحالته.");
  });
});

describe("الحفظ في تعديل الأوردر بيتقال", () => {
  it("الصفحة بترجع بعلامة، وصفحة الأوردر بتقولها مرة واحدة", () => {
    expect(read("app/orders/[id]/edit/page.tsx")).toContain('?saved=1');
    const order = read("app/orders/[id]/page.tsx");
    expect(order).toContain('params.get("saved") !== "1"');
    expect(order).toContain("اتحفظت التعديلات");
    // والعلامة بتتشال من العنوان عشان تحديث الصفحة ما يعيدش الرسالة.
    expect(order).toContain("replaceState");
  });
});
