// The bag prints the money to the piastre, in the shop's own currency.
//
// `cart-client` had its own formatter: whole pounds, with «ج.م» typed into the component. A 349.75 line
// read as 350, and a shop selling in riyals showed pounds over its own prices — the same two faults the
// rest of the money path was fixed for, on the one screen the shopper reads before she pays.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "components/store/cart-client.tsx"), "utf8");

describe("the cart's money", () => {
  it("rounds with the one function, not Math.round", () => {
    expect(source).toContain("roundMoney(value)");
    expect(source).not.toContain("Math.round(value)");
  });

  it("keeps the piastres in what it prints", () => {
    // الصياغة نفسها بقت في `egp()` (lib/store/money.ts) — نفس اللي الستور بيكتب بيه — والسلة بتناديها
    // بدل ما تركّب النص بنفسها، فالسعر مابقاش «2,890 EGP» في سلة كل باقي شاشاتها «2,890 ج.م».
    expect(source).toContain("egp(roundMoney(value), currency)");
    expect(source).not.toContain("${currency}`");
  });

  it("prints the shop's currency, not a typed-in pound sign", () => {
    expect(source).toContain("currency = \"EGP\"");
    expect(source).not.toContain("} ج.م`");
  });

  it("passes the currency at every call site", () => {
    const calls = source.match(/money\([^)]*\)/g) ?? [];
    const withoutCurrency = calls.filter((call) => !call.includes("currency") && !call.includes("value: number"));
    expect(withoutCurrency).toEqual([]);
  });
});
