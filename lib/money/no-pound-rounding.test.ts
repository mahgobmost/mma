// Money is rounded to the piastre, never to the pound.
//
// The same fault kept coming back in different files: `Math.round(price)` on a rate, a unit price, a
// total. It never looks wrong in review — 299.50 becoming 300 is a round number — and the customer is
// charged a pound the shop never asked for, or the shop loses one. `lib/money/round.ts` is the one
// place that rounds money now, and this test is what keeps it that way.
//
// It reads the source, because the fault is a shape and not a function: any new route can write
// `Math.round(shipping)` and no type would notice.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const MONEY = /\bMath\.round\(\s*(?:Number\()?\s*[A-Za-z_$][\w.$]*(price|total|shipping|fee|discount|unit|cost|amount|rate)[\w.$]*/i;

/** The three places a pound-rounding is deliberate, each with the reason it stands. */
const ALLOWED: Array<{ file: string; why: string }> = [
  { file: "app/api/landing/order/route.ts", why: "مقارنة سعر قديم بسجل قديم — مش رقم بيتحصّل ولا بيتخزن" },
  { file: "app/api/landing/source/route.ts", why: "أسعار مقترحة للصفحة الجديدة، المستخدم بيعدّلها قبل النشر" },
  { file: "app/api/inventory/adjust/route.ts", why: "عدد قطع مخزون، مش فلوس" },
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) walk(full, out);
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

describe("الفلوس بتتقرب لقرش", () => {
  it("مفيش Math.round على مبلغ في app/api ولا lib", () => {
    const allowed = new Set(ALLOWED.map((entry) => entry.file));
    const found: string[] = [];
    for (const dir of ["app/api", "lib"]) {
      for (const full of walk(join(root, dir))) {
        const file = relative(root, full).replace(/\\/g, "/");
        if (file.includes(".test.") || file === "lib/money/round.ts" || allowed.has(file)) continue;
        const source = readFileSync(full, "utf8");
        source.split("\n").forEach((line, index) => {
          if (MONEY.test(line)) found.push(`${file}:${index + 1} — ${line.trim().slice(0, 90)}`);
        });
      }
    }
    expect(found).toEqual([]);
  });

  it("كل استثناء في القايمة ليه سبب مكتوب", () => {
    expect(ALLOWED.filter((entry) => !entry.why.trim())).toEqual([]);
  });
});

describe("العرض مابيخسرش القروش", () => {
  it("الفورماتير اللي شاشات الأوردر بتستعمله بيطبع القروش", () => {
    // `maximumFractionDigits: 0` printed 620.83 as 621 on every order screen: the row stores piastres,
    // and the merchant compares that number against the invoice and the drawer.
    const source = readFileSync(join(root, "lib/orders/parity.ts"), "utf8");
    expect(source).toContain("maximumFractionDigits: 2");
    expect(source).not.toContain("maximumFractionDigits: 0");
  });
});
