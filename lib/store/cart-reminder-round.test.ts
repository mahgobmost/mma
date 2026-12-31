// A reminder that quotes a total the shop never charged.
//
// The WhatsApp reminder rounded the cart total to the pound, so a 1,049.97 bag was quoted as «1,050». Every
// other money path rounds to the piastre with `roundMoney`; this one had its own `Math.round`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { roundMoney } from "@/lib/money/round";

const source = readFileSync(join(process.cwd(), "app/carts/page.tsx"), "utf8");

describe("رسالة تذكير السلة", () => {
  it("بتدوّر للقرش زي باقي المسارات", () => {
    expect(roundMoney(1049.97)).toBe(1049.97);
    expect(source).toContain("roundMoney(total)");
    expect(source).not.toContain("Math.round(total)");
  });
});
