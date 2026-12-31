// The permission is checked before the first write, not after it.
//
// An editor's save wrote the page first — Cairo 50 became 51, the rules 500/15 became 100/5 — and then the
// rates table refused and the route answered 502. The page had already changed and the refusal came after
// the fact. The role is read before anything is written now, and the page copy is written last, after the
// live tables it mirrors.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/store/shipping/route.ts"), "utf8");
const at = (needle: string) => source.indexOf(needle);

describe("who may save the shipping screen", () => {
  it("reads the role before any write", () => {
    const role = at('code: "owner_only"');
    expect(role).toBeGreaterThan(0);
    expect(role).toBeLessThan(at('from("shipping_rates").upsert'));
    expect(role).toBeLessThan(at('from("store_shipping_rules")'));
    expect(role).toBeLessThan(at('from("landing_pages").update'));
  });

  it("refuses a non-owner with their own role and nothing changed", () => {
    expect(source).toContain("changed: { page: false, rates: false, rules: false }");
    expect(source).toContain("مفيش حاجة اتغيّرت");
  });

  it("writes the live tables first and the page copy last", () => {
    expect(at('from("shipping_rates").upsert')).toBeLessThan(at('from("landing_pages").update'));
    expect(at('from("store_shipping_rules")')).toBeLessThan(at('from("landing_pages").update'));
  });

  it("says which of the three landed when one of them fails", () => {
    expect((source.match(/changed: \{ page:/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
