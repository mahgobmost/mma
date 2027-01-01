// A limit nobody calls is a promise in a file.
//
// `lib/gateway/guard.ts` had the buckets, the 429 and the retry-after since it was written, and not
// one route asked it. These are the routes that write a shop's money — products, prices, shipping,
// orders, stock, plugins, uploads — and each has to name itself to the limit before it writes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WRITE_ROUTES = [
  "app/api/products/collection/route.ts",
  "app/api/products/collections/route.ts",
  "app/api/products/save/route.ts",
  "app/api/products/sync/route.ts",
  "app/api/orders/status/route.ts",
  "app/api/orders/amount/route.ts",
  "app/api/orders/waybill/route.ts",
  "app/api/orders/block/route.ts",
  "app/api/store/shipping/route.ts",
  "app/api/store/page-content/route.ts",
  "app/api/store/rebuild-page/route.ts",
  "app/api/storefront/menu/route.ts",
  "app/api/storefront/maintenance/route.ts",
  "app/api/inventory/adjust/route.ts",
  "app/api/plugins/route.ts",
  "app/api/agents/route.ts",
  "app/api/landing/images/route.ts",
  "app/api/landing/source/route.ts",
];

describe("every money-writing route asks the rate limit", () => {
  for (const route of WRITE_ROUTES) {
    const source = readFileSync(join(process.cwd(), route), "utf8");

    it(`${route}: imports the shared call`, () => {
      expect(source).toContain('from "@/lib/gateway/route-limit"');
    });

    it(`${route}: names itself to the limit before it writes`, () => {
      const asked = source.indexOf("rateLimit(request,");
      expect(asked).toBeGreaterThan(-1);
      const write = source.search(/\.(insert|update|upsert|delete)\(/);
      if (write > -1) expect(asked).toBeLessThan(write);
    });
  }
});
