// One definition, checked at the source.
//
// The money bug behind the audit was not one wrong line: four files each kept their own list of which
// statuses mean «ملغي» and which mean «اتحصّل», and the lists disagreed. A unit test over
// `revenue.ts` cannot see a fifth list appearing tomorrow, so this one reads the screens and reports
// that answer the question and fails if any of them grows a list of its own again.
//
// It is a guard, not a style rule: the assertion is that the file asks `lib/cod/revenue.ts`, which is
// the only place allowed to know what `cancelled` is spelled like.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

/** The files that answer «where is this order's money?» on a screen or in a report. */
const READERS = [
  "app/api/reports/reconciliation/route.ts",
  "app/api/reports/sales/route.ts",
  "app/dashboard/page.tsx",
  "app/customers/page.tsx",
  "app/customers/[phone]/page.tsx",
  "lib/cod/engine.ts",
  // /bi used to keep the fifth copy of «ملغي» (cancelled + returned, no shipment_returned), which is
  // why a parcel that came back from shipping was revenue on that screen and a loss on every other.
  "lib/bi/store.ts",
];

describe("every screen takes «اتحصّل» and «ملغي» from one place", () => {
  for (const path of READERS) {
    it(`${path} asks lib/cod/revenue`, () => {
      const text = source(path);
      expect(text).toMatch(/from "(?:@\/lib\/cod\/revenue|(?:\.\.?\/)+(?:lib\/)?(?:cod\/)?revenue)"/);
      expect(text).toMatch(/isLostStatus|isCollectedStatus|splitMoney|collectedRevenue|collectedAmountOf|moneyWhereOf/);
    });

    it(`${path} keeps no status list of its own`, () => {
      const text = source(path);
      // A set of status keys is the shape the copies took; the normalizer already knows every
      // spelling, so a literal like "shipment_returned" in one of these files is a copy being born.
      expect(text).not.toMatch(/new Set\(\[\s*"(cancelled|canceled|returned|shipment_returned|delivered)"/);
      expect(text).not.toMatch(/const (LOST|CANCELLED|CANCELED|DELIVERED|ON_THE_ROAD)\b/);
      expect(text).not.toMatch(/"shipment_returned"/);
    });
  }
});

/**
 * The second half of the same rule: the column that can hold the real cash is worthless if no screen
 * writes it and no report reads it — which is exactly what the audit found. This fails if a screen
 * stops offering the field, or a report stops reading it.
 */
describe("the recorded collection is written on the order and read by the reports", () => {
  const REPORTS = [
    "app/api/reports/reconciliation/route.ts",
    "app/api/reports/sales/route.ts",
    "app/dashboard/page.tsx",
    "app/cod/page.tsx",
    "app/ceo/page.tsx",
  ];

  for (const path of REPORTS) {
    it(`${path} reads cod_collected`, () => {
      const text = source(path);
      expect(text).toContain("cod_collected");
      // ...and hands it to the one definition instead of adding up invoices itself.
      expect(text).toMatch(/collected:\s*(row|order)\.(cod_collected|collected)/);
    });
  }

  it("the order screen offers the amount and the route enforces the cap", () => {
    const screen = source("app/orders/[id]/page.tsx");
    expect(screen).toContain("المبلغ المحصّل");
    expect(screen).toContain("codCollected");
    expect(screen).toContain("isCollectedStatus");
    const route = source("app/api/orders/status/route.ts");
    expect(route).toContain("collectedInput");
    expect(route).toContain("cod_collected");
  });
});

/**
 * The refund leaves the shop and nothing subtracted it, so «اتحصّل» was a number that only grew. Every
 * screen that prints collected money now asks `netCollected`, which returns the three parts together:
 * what came in, what went back, and what stayed.
 */
describe("collected money is the same three numbers everywhere", () => {
  const SCREENS = [
    "app/api/reports/reconciliation/route.ts",
    "lib/cod/engine.ts",
    "app/cod/page.tsx",
    "app/dashboard/page.tsx",
    "app/bi/page.tsx",
    "app/customers/[phone]/page.tsx",
  ];

  for (const path of SCREENS) {
    it(`${path} asks netCollected`, () => {
      expect(source(path)).toContain("netCollected");
    });
  }
});

// --- where stock lives ------------------------------------------------------------------------------
//
// The other definition that had two homes: which counter a sale moves. A product with options moves
// its options' stock, and the product's own number is a display total. The screen had this in
// `app/inventory/levels.ts` and the inventory report had its own copy of the same two lines. They
// agreed the day they were written; the first change to either would have made a screen and a report
// print two different shelf counts, and every stock number in the app is built on this rule.
//
// The rule now lives in `lib/inventory/levels.ts`. This guard fails if a second copy grows anywhere in
// the stock paths: the fingerprint is the comparison that decides it.
import { readdirSync, statSync } from "node:fs";

function filesUnder(dir: string): string[] {
  let out: string[] = [];
  for (const entry of readdirSync(join(ROOT, dir))) {
    const path = join(dir, entry);
    const full = join(ROOT, path);
    if (statSync(full).isDirectory()) out = out.concat(filesUnder(path));
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) out.push(path);
  }
  return out;
}

describe("«الستوك بيتحرك منين» is written once", () => {
  const STOCK_PATHS = ["app/api/reports", "app/reports", "app/inventory", "app/api/inventory"];
  const FINGERPRINT = /\.every\(\s*\(?\s*(?:option|variant)\s*\)?\s*=>\s*(?:option|variant)\.stock\s*!==\s*null/;

  it("only lib/inventory/levels.ts decides it", () => {
    const offenders = STOCK_PATHS.flatMap(filesUnder).filter((path) => FINGERPRINT.test(source(path)));
    expect(offenders).toEqual([]);
    expect(source("lib/inventory/levels.ts")).toMatch(FINGERPRINT);
  });

  it("the report asks that file instead of computing it", () => {
    const text = source("app/api/reports/inventory/route.ts");
    expect(text).toMatch(/from "@\/lib\/inventory\/levels"/);
    expect(text).toMatch(/stockLevels\(/);
  });

  it("the screen's own path still resolves to the same file", () => {
    expect(source("app/inventory/levels.ts")).toMatch(/export \* from "@\/lib\/inventory\/levels"/);
  });
});

describe("التحصيل مش حالة دفع", () => {
  it("أوردر مردود بيفضل مردود لو اتسجل عليه تحصيل", async () => {
    // 22:51:05: كتابة «المبلغ المحصّل» على أوردر مردود قلبت الحالة لـ«تم الدفع»، والليستة والـCSV
    // رجعوا يعدّوا الفلوس محصّلة والعميل استلمها — مرتين في نفس التقرير.
    const { paymentAfterCollection } = await import("./collection");
    expect(paymentAfterCollection(399, null, "refunded")).toBeNull();
    expect(paymentAfterCollection(399, null, "paid")).toBe("paid");
    expect(paymentAfterCollection(0, null, "unpaid")).toBeNull();
    // اللي بيطلب الحالة صراحةً بيفضل هو اللي بيحددها.
    expect(paymentAfterCollection(399, "unpaid", "refunded")).toBeNull();
  });

  it("الراوت بيقرا الحالة الحالية قبل ما يكتب التحصيل", () => {
    const route = readFileSync(join(process.cwd(), "app/api/orders/status/route.ts"), "utf8");
    expect(route).toContain("paymentAfterCollection(collected.amount, requestedPayment, current.payment_status)");
    expect(route).toContain("total,payment_status");
  });
});
