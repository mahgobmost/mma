// The rule only counts if the route asks it.
//
// A promise of «14 يوم استرجاع» printed on the page and measured nowhere is the same bug as a limit
// nobody calls: the sentence exists, the behaviour does not. This reads the create path and insists
// the window is asked, on the order's own delivery time, before a return is written — and that an
// exception is something the merchant says, not something the code assumes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/returns/route.ts"), "utf8");

describe("the return window is applied where returns are created", () => {
  it("imports the rule", () => {
    expect(source).toContain('from "@/lib/returns/window"');
  });

  it("reads the delivery time from the order row", () => {
    expect(source).toContain("delivered_at");
  });

  it("refuses a return past the window unless the merchant overrides it", () => {
    expect(source).toContain("outside_return_window");
    expect(source).toContain("body.override !== true");
  });

  it("asks before the return is written", () => {
    const asked = source.indexOf("returnWindow({");
    const write = source.indexOf('from("store_returns").insert');
    expect(asked).toBeGreaterThan(-1);
    if (write > -1) expect(asked).toBeLessThan(write);
  });
});
