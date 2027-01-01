// The order desk is the one place a viewer could change money.
//
// The policy on `landing_orders` refuses the write either way, and a refused write comes back with no
// error and no row — so the desk said «اتحفظ» over an order that never moved. These four routes are
// where a status, an amount, a waybill and a block are written; each has to ask for the editor role
// and say it, before it writes anything.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROUTES = [
  "app/api/orders/status/route.ts",
  "app/api/orders/amount/route.ts",
  "app/api/orders/waybill/route.ts",
  "app/api/orders/block/route.ts",
];

describe("the order desk asks for the editor role", () => {
  for (const route of ROUTES) {
    const source = readFileSync(join(process.cwd(), route), "utf8");

    it(`${route}: imports the shared guard`, () => {
      expect(source).toContain('from "@/lib/api/workspace-guard"');
      expect(source).toContain("canEditWorkspace");
      expect(source).toContain("forbiddenEdit");
    });

    it(`${route}: checks the order's own workspace`, () => {
      expect(source).toMatch(/canEditWorkspace\(editor\.caller, \w+\.workspace_id\)/);
      expect(source).toContain("if (!editor.ok) return editor.response;");
    });

    it(`${route}: asks before the first write`, () => {
      const asked = source.indexOf("canEditWorkspace(editor.caller");
      const write = source.indexOf(".update(");
      expect(asked).toBeGreaterThan(-1);
      expect(write).toBeGreaterThan(-1);
      expect(asked).toBeLessThan(write);
    });
  }
});
