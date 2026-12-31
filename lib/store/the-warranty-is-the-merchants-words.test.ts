// The storefront draws a warranty badge only when the shop's own words reach it. A default would put a
// promise on the page that nobody at the shop made — «سنة على التصنيع» was exactly that, written by a
// builder and shown as the merchant's. So the field exists end to end, and an empty box draws nothing.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const screen = readFileSync(join(root, "app/store-pages/page.tsx"), "utf8");
const route = readFileSync(join(root, "app/api/store/page-content/route.ts"), "utf8");
const checkout = readFileSync(join(root, "app/s/[slug]/checkout/page.tsx"), "utf8");
const product = readFileSync(join(root, "app/s/[slug]/p/[id]/page.tsx"), "utf8");

describe("the warranty line", () => {
  it("is written by the merchant and stored on the page row", () => {
    expect(screen).toContain('label="الضمان"');
    expect(screen).toContain("warranty,");
    expect(route).toContain("nextOptions.warranty = warrantyText");
  });

  it("is read back, so a save that did not land is not called «اتحفظ»", () => {
    expect(route).toContain("storedWarranty !== warrantyText");
    expect(route).toContain('"الضمان ماتحفظش"');
  });

  it("reaches the badge on the pages that draw it", () => {
    expect(checkout).toContain("warranty={store.body?.options?.warranty ?? null}");
    expect(product).toContain("warranty={store.body?.options?.warranty ?? null}");
  });

  it("has no default: an empty box is a shop with no warranty, not a year on the manufacture", () => {
    for (const file of [screen, route]) {
      expect(file).not.toContain("سنة على التصنيع");
      expect(file).not.toContain("ضمان سنة");
    }
  });

  it("clears when the merchant empties the box", () => {
    expect(route).toContain("delete nextOptions.warranty");
  });
});
