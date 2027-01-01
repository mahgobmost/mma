// The limit has to be read from the page the shop published, never from the request.
//
// A `maxQty` in the body is the buyer's number: anyone can edit a JSON body, so a limit the buyer sends
// is not a limit. These read both order routes and insist the value comes from the stored page row.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("quantity limits are the page's, not the buyer's", () => {
  it("the store's order route reads the published row", () => {
    const route = read("app/api/store/order/route.ts");
    expect(route).toContain("qtyLimitsFrom(store.body?.options)");
    expect(route).not.toContain("qtyLimitsFrom(body");
  });

  it("the landing order route reads the published row", () => {
    const route = read("app/api/landing/order/route.ts");
    expect(route).toContain("qtyLimitsFrom(row?.body?.options)");
    expect(route).not.toContain("qtyLimitsFrom(body");
  });

  it("the form offers the same two numbers the server will apply", () => {
    const form = read("app/s/[slug]/p/[id]/buy-form.tsx");
    expect(form).toContain("minQty");
    expect(form).toContain("maxQty");
    const page = read("app/s/[slug]/p/[id]/page.tsx");
    expect(page).toContain("qtyLimitsFrom(store.body?.options)");
  });

  it("the published landing form carries the limits too", () => {
    const render = read("lib/landing/render-options.ts");
    expect(render).toContain("minQty?: number");
    expect(render).toContain("qtyMax");
  });
});
