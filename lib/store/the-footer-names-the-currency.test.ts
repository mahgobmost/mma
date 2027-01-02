// «الأسعار بعملة غير محددة» في فوتر متجر عملته EGP. السبب: `components/store/frame.tsx` كان بيرندر
// الفوتر من غير ما يبعت العملة، فالقيمة الافتراضية null — والصفحة الرئيسية لوحدها كانت بتبعتها.
// الفوتر بيقول للعميل عملة الأسعار، فلازم تيجي من نفس المصدر اللي الأسعار بتتقرا منه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readStoreOptions } from "./store-options";

const frame = readFileSync(join(process.cwd(), "components/store/frame.tsx"), "utf8");
const home = readFileSync(join(process.cwd(), "app/s/[slug]/page.tsx"), "utf8");

describe("الفوتر بيسمّي العملة", () => {
  it("كل مكان بيرندر الفوتر بيبعت العملة", () => {
    expect(frame).toContain("currency={(await storeOptions(slug)).currency}");
    // الصفحة الرئيسية بتقرا الإعدادات مرة واحدة جوه `Promise.all` وبتسلّم عملتها للفوتر.
    // الصفحة الرئيسية بتبعت عملة العرض (كود + سعر الصرف) للفوتر — الجملة بتقول السعر اللي الأرقام بيه.
    expect(home).toContain("currency={shopMoney}");
    // ومفيش مكان تاني بيرندر الفوتر من غيرها.
    const renders = [frame, home].join("\n").match(/<StoreFooter[^>]*>/g) ?? [];
    expect(renders.length).toBeGreaterThan(0);
    for (const tag of renders) expect(tag).toContain("currency=");
  });

  it("والعملة الافتراضية محددة، مش فاضية", () => {
    expect(readStoreOptions({}).currency).toBe("EGP");
    expect(readStoreOptions({ currency: "EGP" }).currency).toBe("EGP");
    expect(readStoreOptions({ currency: "usd" }).currency).toBe("USD");
    expect(readStoreOptions({ currency: "zzz" }).currency).toBe("EGP");
  });
});
