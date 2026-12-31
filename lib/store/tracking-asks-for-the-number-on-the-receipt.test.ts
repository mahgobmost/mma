// The customer reads a number off her receipt. The lookup searched for the start of a uuid.
//
// A prefix of the id is an accident of how the row was made: it changes if the order is reissued, it says
// nothing to the person holding the receipt, and a database that never had the column would answer «مفيش
// أوردر» to somebody who has one. The number she was given is `order_no`, and that is what is asked for
// first; the prefix stays as the fallback for orders placed before the column existed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/store/track/route.ts"), "utf8");

describe("looking an order up", () => {
  it("asks for the order's own number, with the phone, before anything else", () => {
    expect(route).toContain('.eq("order_no", number)');
    expect(route).toContain('.in("phone", phones)');
    const byNumber = route.indexOf('.eq("order_no", number)');
    const byPrefix = route.indexOf("uuidPrefixRange(number)");
    expect(byNumber).toBeGreaterThan(-1);
    expect(byPrefix).toBeGreaterThan(byNumber);
  });

  it("falls back to the id prefix, and only then", () => {
    expect(route).toContain("if (byNumber.error || !found) {");
    // The fallback asks for the range only when the number is a uuid prefix at all; a receipt number is
    // not, and `id >= ''` is not a uuid, so the read is skipped instead of crashing.
    expect(route).toContain('.gte("id", range.from)');
    expect(route).toContain('if (!range) {');
    // A failed read of the new column is not «مفيش أوردر»: it is the other lookup's turn.
    expect(route).not.toContain('if (byNumber.error) return fail(500');
  });

  it("still refuses to answer with an order that is not this phone's", () => {
    expect(route).toContain('const phones = phoneCandidates(String(body.phone ?? ""));');
    expect(route).toContain('if (!phones.length) return fail(400, "bad_phone"');
  });
});
