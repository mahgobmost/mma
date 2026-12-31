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
  "lib/cod/engine.ts",
];

describe("every screen takes «اتحصّل» and «ملغي» from one place", () => {
  for (const path of READERS) {
    it(`${path} asks lib/cod/revenue`, () => {
      const text = source(path);
      expect(text).toMatch(/from "@\/lib\/cod\/revenue"|from "\.\/(revenue|\.\.\/cod\/revenue)"|from "\.\.\/\.\.\/\.\.\/\.\.\/lib\/cod\/revenue"/);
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
