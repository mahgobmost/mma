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
  it("asks one function for the order, with the shop, the number and the phone", () => {
    // RLS answered `[]` to the anonymous key, so a read of the table looked correct and found nothing: the
    // page told every customer «مفيش أوردر». The question is asked of `track_order` now, and the function
    // decides what comes back.
    expect(route).toContain('sb.rpc("track_order"');
    expect(route).toContain("p_slug: slug");
    // What she typed, not a normalised copy of it: normalising first threw the id away and left its digits,
    // so a pasted order id could never match. Both shapes reach the function as typed.
    expect(route).toContain("p_number: typed");
    expect(route).toContain("p_phone:");
    // The table itself is not read by this route any more.
    expect(route).not.toContain('.from("landing_orders")');
  });

  it("says «مفيش أوردر» only when the function answered with nothing", () => {
    expect(route).toContain("if (!hit) {");
    // A failure of the call is not «مفيش أوردر»: it is a fault on our side, and it says so.
    expect(route).toContain('return fail(500, "orders_read_failed"');
  });

  it("still refuses to answer with an order that is not this phone's", () => {
    expect(route).toContain('const phones = phoneCandidates(String(body.phone ?? ""));');
    expect(route).toContain('if (!phones.length) return fail(400, "bad_phone"');
  });
});
