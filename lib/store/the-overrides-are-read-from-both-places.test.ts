// The overrides are written in two shapes, because the publish path moved them.
//
// A page saved before that fix carries `options.themeOverrides`; one saved after carries
// `body.themeOverrides`. The storefront page already read both — `lib/store/page.ts` read only the top
// level, so the theme object handed to the renderer and the variables resolved from it could disagree
// about what colour the shop is. Two readers, one rule.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("where a saved override is read from", () => {
  it("the store's own read takes both shapes", () => {
    const page = read("lib/store/page.ts");
    expect(page).toContain("body.themeOverrides ??");
    expect(page).toContain("options as { themeOverrides?: Record<string, string | number> }");
    expect(page).toContain("applyOverrides(themeById(previewTheme ?? body.theme), storedOverrides)");
  });

  it("and the storefront page reads the same two", () => {
    const storefront = read("app/s/[slug]/page.tsx");
    expect(storefront).toContain("store.body.themeOverrides ??");
    expect(storefront).toContain("?.themeOverrides ?? null");
  });
});
