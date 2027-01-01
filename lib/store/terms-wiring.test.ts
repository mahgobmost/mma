// The box only counts if both ends agree: the form sends the acceptance, and the route refuses the
// order without it. A checkbox on its own is a picture of consent.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("the terms box is enforced, not drawn", () => {
  it("the product form sends the acceptance", () => {
    const form = read("app/s/[slug]/p/[id]/buy-form.tsx");
    expect(form).toContain("termsAccepted: accepted");
    expect(form).toContain('type="checkbox"');
    expect(form).toContain("policies/terms");
  });

  it("the store's order route refuses an order without it", () => {
    const route = read("app/api/store/order/route.ts");
    expect(route).toContain("termsProblem({ accepted: body.termsAccepted, required: true })");
    const asked = route.indexOf("termsProblem(");
    const write = route.search(/\.insert\(|\.rpc\(/);
    if (write > -1) expect(asked).toBeLessThan(write);
  });

  it("the landing order route asks only when the page turned the box on", () => {
    const route = read("app/api/landing/order/route.ts");
    expect(route).toContain("termsRequired(row?.body?.options)");
  });
});
