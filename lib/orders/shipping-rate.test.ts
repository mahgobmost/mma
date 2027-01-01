// An unset delivery price is not a free delivery.
//
// `recordedRate` returned `price: 0` for a governorate the merchant never priced, and the routes wrote
// that zero into the order: the customer was told delivery was free, the shop lost the money, and no
// report could see it because zero is also what a real «شحن مجاني» looks like. The two facts are now
// two values: `null` for "nobody set a price", `0` for "the merchant set it free".
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { recordedRate } from "./shipping";

const root = process.cwd();

describe("a governorate with no rate", () => {
  it("is not a zero", () => {
    expect(recordedRate({ القاهرة: 50 }, "أسوان")).toEqual({ price: null, recorded: false });
    expect(recordedRate(null, "أسوان")).toEqual({ price: null, recorded: false });
  });

  it("is a zero only when the merchant made it free", () => {
    expect(recordedRate({ أسوان: 0 }, "أسوان")).toEqual({ price: 0, recorded: true });
  });

  it("is refused by the landing order, not charged as free", () => {
    const source = readFileSync(join(root, "app/api/landing/order/route.ts"), "utf8");
    expect(source).toContain("no_rate");
    expect(source).toMatch(/if \(!rate\.recorded \|\| rate\.price === null\)/);
  });

  it("blocks the manual order before it is saved", () => {
    const source = readFileSync(join(root, "app/orders/new/page.tsx"), "utf8");
    expect(source).toContain("recordedRate(");
    expect(source).toContain("!rate.recorded");
    // The total cannot be printed without the delivery price it is made of.
    expect(source).toMatch(/shipping === null \? null : roundMoney\(orderTotal/);
  });
});
