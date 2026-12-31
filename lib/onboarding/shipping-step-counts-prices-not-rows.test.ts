// Every account is seeded with the twenty-seven governorates, so counting rows said «الشحن خلص» to a
// merchant who had priced nothing — and her shop refused every order outside the one governorate the
// seed happens to fill. The step counts prices, not rows.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { storeSteps } from "./store-path";

const source = readFileSync(join(process.cwd(), "lib/onboarding/store-path.ts"), "utf8");

describe("the shipping step", () => {
  it("counts the rows that state a price above zero or say «مجاني»", () => {
    // `not.is.null` was not enough: the seed writes 0 as often as null, so a merchant who had priced
    // nothing still counted twenty-seven rates and the step said «خلص».
    expect(source).toContain('.or("price.gt.0,is_free.is.true")');
    expect(source).toContain('.from("shipping_rates")');
    expect(source).not.toContain('price.not.is.null');
  });

  it("is not done while nothing is priced, even with twenty-seven rows", () => {
    const steps = storeSteps({ store: true, products: 2, shipping: 0, theme: true, orders: 0, projects: 1 });
    const step = steps.find((item) => item.key === "shipping");
    expect(step?.done).toBe(false);
    expect(step?.detail).toContain("مفيش سعر شحن مسجّل");
  });

  it("is done once one governorate carries a price", () => {
    const steps = storeSteps({ store: true, products: 2, shipping: 1, theme: true, orders: 0, projects: 1 });
    expect(steps.find((item) => item.key === "shipping")?.done).toBe(true);
  });
});
