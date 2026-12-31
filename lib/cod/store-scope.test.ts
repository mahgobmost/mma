// Every report reads one shop.
//
// RLS decides what a person may read; it does not decide what a number counts. A merchant with two
// stores was reading their two stores added together on the dashboard, the COD screen, the sales
// report and the board — numbers nobody could reproduce from either shop's own rows, and numbers
// nobody questions because they look complete.
//
// This guard reads the screens and reports that count orders. Every one of them must name a
// workspace, and take it from the one place that answers «which shop» — `activeWorkspaceId`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const source = (path: string) => readFileSync(join(ROOT, path), "utf8");

const REPORTS = [
  "app/dashboard/page.tsx",
  "app/cod/page.tsx",
  "app/ceo/page.tsx",
  "app/bi/page.tsx",
  "app/customers/page.tsx",
  "app/customers/[phone]/page.tsx",
  "app/api/reports/sales/route.ts",
  "app/api/reports/reconciliation/route.ts",
];

describe("a report counts one shop's orders", () => {
  for (const path of REPORTS) {
    it(`${path} filters its order read by workspace`, () => {
      const text = source(path);
      expect(text, `${path} does not read orders at all`).toContain('from("landing_orders")');
      expect(text).toContain("workspace_id");
      expect(text).toMatch(/activeWorkspaceId|searchParams\.get\("workspace"\)/);
    });
  }
});
