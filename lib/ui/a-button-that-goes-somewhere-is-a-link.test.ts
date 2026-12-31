// `<a><button>` — two interactive elements nested, which HTML does not allow.
//
// A `<Button>` inside a `<Link>` reaches the browser as a button inside an anchor: focus order breaks, a
// keyboard user stops twice on one action, and a screen reader announces a button that is also a link.
// `/project` was fixed at the call site; the other twenty were still nested, and a call-site fix teaches
// nothing to the next screen. The kit now renders the link itself when it is given `href`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const kit = readFileSync(join(process.cwd(), "components/ui/kit.tsx"), "utf8");

const pages = [
  "app/project/page.tsx",
  "app/plan/page.tsx",
  "app/carts/page.tsx",
  "app/pages/page.tsx",
  "app/campaign/page.tsx",
  "app/collections/page.tsx",
  "app/reports/reconciliation/page.tsx",
  "app/products/page.tsx",
  "app/products/[id]/page.tsx",
  "app/products/options/page.tsx",
  "app/orders/page.tsx",
  "app/orders/[id]/edit/page.tsx",
  "components/screen-closed.tsx",
  "components/order-shipping.tsx",
];

describe("a button that goes somewhere", () => {
  it("renders as a link, not as a button", () => {
    expect(kit).toContain("href?: string;");
    expect(kit).toContain("<Link href={href} prefetch={prefetch}");
    // One skin for both elements, so a link looks like the button it replaces.
    expect(kit).toContain("style={skinStyle}");
  });

  it("stays shut when it is off, instead of navigating anyway", () => {
    expect(kit).toContain('aria-disabled="true"');
  });

  it("leaves no page nesting a button inside a link", () => {
    for (const page of pages) {
      const source = readFileSync(join(process.cwd(), page), "utf8");
      const nested = /<Link\b[^>]*>\s*<Button\b/.test(source);
      expect(nested, `${page} still nests a Button in a Link`).toBe(false);
    }
  });
});
