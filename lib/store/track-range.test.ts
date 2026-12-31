// The order number is a uuid prefix, and a prefix is a range the database can answer.
//
// The tracking page read the last twenty orders of the customer's phone and matched the number in memory:
// an order older than those twenty answered «مفيش أوردر بالرقم والموبايل دول» while it sat in the shop, and
// the customer was told her order does not exist.
import { describe, expect, it } from "vitest";
import { uuidPrefixRange } from "@/lib/store/track";

describe("the range a number covers", () => {
  it("is the whole block of uuids that start with it", () => {
    expect(uuidPrefixRange("a1b2c3d4")).toEqual({
      from: "a1b2c3d4-0000-0000-0000-000000000000",
      to: "a1b2c3d4-ffff-ffff-ffff-ffffffffffff",
    });
  });

  it("takes the number the way a person types it", () => {
    expect(uuidPrefixRange("A1B2-C3D4")?.from).toBe("a1b2c3d4-0000-0000-0000-000000000000");
  });

  it("refuses a number too short to be one order", () => {
    expect(uuidPrefixRange("a1b")).toBeNull();
    expect(uuidPrefixRange("")).toBeNull();
  });

  it("the route asks the database for that range, not for her recent history", () => {
    const source = require("node:fs").readFileSync(require("node:path").join(process.cwd(), "app/api/store/track/route.ts"), "utf8");
    expect(source).toContain("uuidPrefixRange(number)");
    // The bound is the range's own, and the read only runs when there is a range: `range?.from ?? ""` sent
    // an empty string to a uuid column, which Postgres refuses — a miss became a 500 for every short number.
    expect(source).toContain('.gte("id", range.from)');
    expect(source).toContain('if (!range) {');
    expect(source).toContain('.lt("id", range.to)');
    expect(source).not.toContain(".limit(20)");
  });
});
