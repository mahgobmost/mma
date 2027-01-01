// A lock that nothing asks about is a lock on a door nobody checks.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("the store's password is enforced on the server", () => {
  it("the layout asks before it renders the shop", () => {
    const layout = read("app/s/[slug]/layout.tsx");
    expect(layout).toContain("gateCookieValid");
    expect(layout).toContain("GateForm");
    const asked = layout.indexOf("gateCookieValid");
    const children = layout.indexOf("return children;");
    expect(asked).toBeGreaterThan(-1);
    expect(asked).toBeLessThan(children);
  });

  it("the route never stores the word itself", () => {
    const route = read("app/api/storefront/password/route.ts");
    expect(route).toContain("makeGate(");
    expect(route).not.toContain("password: password");
    expect(route).toContain("httpOnly: true");
  });

  it("a guess costs a limited number of tries", () => {
    const limits = read("lib/gateway/rate-limit.ts");
    expect(limits).toContain('"POST /api/storefront/password": { limit: 5');
    const route = read("app/api/storefront/password/route.ts");
    expect(route).toContain('rateLimit(request, "POST /api/storefront/password")');
  });

  it("only an editor of that shop may set it", () => {
    const route = read("app/api/storefront/password/route.ts");
    expect(route).toContain("canEditWorkspace(editor.caller, row.workspace_id)");
  });
});
