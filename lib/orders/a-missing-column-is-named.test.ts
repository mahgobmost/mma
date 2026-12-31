// The shop stopped selling for one reason, and the reason never reached anyone: the order route wrote a
// column the table did not have yet, Postgres answered 42703, the customer read «السيستم مش قادر» and the
// log said nothing a person could act on. These tests hold the answer to that class: the customer keeps a
// sentence that is true and not about her, and the log names the missing column as a missing migration.
import { describe, expect, it } from "vitest";
import { placeFailure } from "./place";

const SYSTEM = "السيستم مش قادر يسجّل الأوردر دلوقتي";

describe("an order the database refused", () => {
  it("names a missing column as a pending migration, not as a code for the customer", () => {
    const failure = placeFailure({
      data: null,
      error: { code: "42703", message: 'column "channel" of relation "landing_orders" does not exist', details: null, hint: null },
    });
    expect(failure).not.toBeNull();
    expect(failure!.code).toBe("schema_out_of_date");
    // The customer reads a sentence about the shop, never the database's own words or its code.
    expect(failure!.message).toContain(SYSTEM);
    expect(failure!.message).not.toContain("42703");
    expect(failure!.message).not.toContain("channel");
    // Whoever reads the log is told what to do.
    expect(failure!.log).toContain("عمود ناقص");
    expect(failure!.log).toContain("channel");
  });

  it("keeps the database's own words in the log for every other refusal", () => {
    const failure = placeFailure({ data: null, error: { code: "23505", message: "duplicate key value", details: "x", hint: "y" } });
    expect(failure!.code).toBe("23505");
    expect(failure!.log).toContain("duplicate key value");
    expect(failure!.message).toContain(SYSTEM);
  });

  it("still says «جرّب تاني» only where trying again can work", () => {
    const throttled = placeFailure({ data: { ok: false, code: "too_many_orders" }, error: null });
    expect(throttled!.status).toBe(429);
    expect(throttled!.message).toContain("جرّب بعد شوية");
  });
});
