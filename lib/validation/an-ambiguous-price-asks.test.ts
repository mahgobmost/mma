// الحارس: الرقم الغامض بيتسأل عنه في الشاشة، مش بيتحفظ بأي قراءة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const product = readFileSync(join(root, "app/products/product-form.tsx"), "utf8");
const order = readFileSync(join(root, "app/orders/[id]/page.tsx"), "utf8");

describe("an ambiguous amount", () => {
  it("asks in the product price field with both readings", () => {
    expect(product).toContain("priceState.ambiguous");
    expect(product).toContain("تقصد أنهي رقم؟");
    expect(product).toContain("setPrice(String(option))");
  });

  it("asks in the collected-amount field too", () => {
    expect(order).toContain("collectedState.ambiguous");
    expect(order).toContain("تقصد أنهي مبلغ؟");
    expect(order).toContain("setCollectedDraft(String(option))");
  });

  it("keeps saving closed until the person picks", () => {
    expect(order).toContain("Boolean(collectedState.ambiguous)");
  });
});
