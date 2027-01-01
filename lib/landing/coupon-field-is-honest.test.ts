// A coupon box in a shop with no working code promises a discount the shop cannot give.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("the coupon field follows the shop's live codes", () => {
  it("the renderer can leave the field out", () => {
    const render = read("lib/landing/render-options.ts");
    expect(render).toContain("hasActiveCoupon?: boolean");
    expect(render).toContain('o.hasActiveCoupon === false');
  });

  it("the publisher counts live codes instead of reading rows", () => {
    const publish = read("app/api/landing/publish/route.ts");
    expect(publish).toContain('count: "exact"');
    expect(publish).toContain('.eq("active", true)');
    expect(publish).toContain("hasActiveCoupon");
  });
});
