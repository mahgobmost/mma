// One definition of «published», or the shop answers two things at once.
//
// `/s/<slug>` refused a store with no finished HTML; `/s/<slug>/pages/about`, `/collection/…`, `/faq`,
// `/policies/…`, `/search`, `/cart` and `/checkout` served it. The logo and «الرئيسية» on every one of those
// pages point at the address that 404s, so a visitor arriving from an ad saw «الصفحة مش موجودة» on the first
// click — and the onboarding step called the same shop done.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { rowActions } from "./pages-row-actions";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hasStoreSlug, liveStore } from "./published";

const root = process.cwd();

/** Every page under app/s/[slug], found by walking — a route added tomorrow is covered the day it lands. */
function storePages(dir = join(root, "app/s/[slug]")): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...storePages(path));
    else if (name === "page.tsx") out.push(path);
  }
  return out;
}

describe("متجر منشور يعني حاجة واحدة", () => {
  it("المتجر شغال بمجرد ما يبقى له slug — مش بمجرد ما يبقى له html", () => {
    // A store is built from its row on every request; a landing page is stored html. Two different rulers.
    expect(hasStoreSlug({ slug: "qa-store-2312", facts: {}, theme: "dawn" })).toBe(true);
    expect(hasStoreSlug({ html: "<html></html>" })).toBe(false);
    expect(hasStoreSlug({ slug: "  " })).toBe(false);
  });

  it("صف من غير slug مش متجر شغال", () => {
    expect(liveStore({ published: false })).toBeNull();
  });

  it("اللي اتنشر هو اللي بيخدم", () => {
    expect(liveStore({ published: true })).toMatchObject({ published: true });
  });

  it("مفيش متجر خالص", () => {
    expect(liveStore(null)).toBeNull();
  });

  it("كل صفحة تحت /s/[slug] بتقرا نفس الشرط", () => {
    // `thanks/[id]` and `track` are left out on purpose: they are one customer's receipt and order status, not
    // a claim that the shop is open — a paid order must stay readable even if the shop is later unpublished.
    // `thanks/[id]` and `track` are one customer's receipt and order status, not a claim that the shop is open:
    // a paid order stays readable even if the shop is later unpublished. `[...rest]` and `__not_found` are the
    // 404 handlers themselves, and they render no store.
    const receipts = new Set([
      "app/s/[slug]/thanks/[id]/page.tsx",
      "app/s/[slug]/track/page.tsx",
      "app/s/[slug]/orders/page.tsx",
      "app/s/[slug]/[...rest]/page.tsx",
      "app/s/[slug]/__not_found/page.tsx",
    ]);
    const missing: string[] = [];
    for (const path of storePages()) {
      const relative = path.slice(root.length + 1);
      if (receipts.has(relative)) continue;
      const source = readFileSync(path, "utf8");
      // The rule reaches the page one of three ways, and all three are the same rule: `liveStore`/`storeIsLive`
      // from lib/store, `isPublishedBody` for a page that reads its own row, or the explicit `store.published`
      // check when the page has to tell a draft from a missing shop.
      const checks = ["liveStore(", "storeIsLive(", "hasStoreSlug(", "store.published"];
      if (!checks.some((check) => source.includes(check))) missing.push(relative);
    }
    expect(missing).toEqual([]);
  });

  it("«جهّز متجرك» بيقيس نفس الحاجة — الختم اللي مسار النشر بيكتبه", () => {
    const path = readFileSync(join(root, "lib/onboarding/store-path.ts"), "utf8");
    expect(path).toContain("hasStoreSlug(body)");
    // And the predicate itself is the one place the rule is written.
    const page = readFileSync(join(root, "lib/store/page.ts"), "utf8");
    const pure = readFileSync(join(root, "lib/store/published.ts"), "utf8");
    // The rule is written once, in a leaf module a client screen can import without reaching the service key.
    expect(pure).toContain("export function hasStoreSlug");
    expect(pure).not.toContain("import ");
    expect(page).toContain("const published = hasStoreSlug(body);");
  });
});

describe("المتجر المسودة", () => {
  it("الصفحات الداخلية بتقول «لسه مش منشور» مش ٤٠٤", () => {
    const notFound = readFileSync(join(root, "components/store/not-found.tsx"), "utf8");
    expect(notFound).toContain("draft:");
    expect(notFound).toContain("المتجر ده لسه بيتجهّز");
    for (const relative of ["app/s/[slug]/page.tsx", "app/s/[slug]/pages/[key]/page.tsx", "app/s/[slug]/collection/[name]/page.tsx"]) {
      const source = readFileSync(join(root, relative), "utf8");
      expect(source, relative).toContain('kind="draft"');
    }
  });

  it("زرار محرر الثيم بيقول اللي بيعمله", () => {
    const editor = readFileSync(join(root, "app/themes/theme-editor.tsx"), "utf8");
    expect(editor).toContain("حفظ التخصيص");
    // The word «نشر» is not on a button any more: publishing lives in /pages and writes the finished HTML.
    expect(editor).not.toContain(">نشر</button>");
    expect(editor).toContain("هو «انشر» في صفحة «الصفحات»");
  });
});

describe("المتجر مش لاندنج", () => {
  it("/pages مابيقولش عن متجر «مسودة» عشان مفيش html", () => {
    const pages = readFileSync(join(root, "app/pages/page.tsx"), "utf8");
    expect(pages).toContain("isStoreRow(row)");
    expect(pages).toContain("متجر شغال");
    // And it is not offered a republish either: a store has no stored HTML, so it can never be «current»,
    // and the button that was drawn for that answered «مسودة ماتنشرتش بعد» about a shop that is live.
    expect(rowActions({ id: "s1", body: { slug: "mahgobmost-voltstore" } }, { currentForm: false })).toMatchObject({
      kind: "store",
      live: true,
      publish: false,
      republish: false,
    });
  });

  it("اللاندنج بيفضل بشرط html", () => {
    // The landing page is stored HTML: no html, nothing to serve.
    const publish = readFileSync(join(root, "app/api/landing/publish/route.ts"), "utf8");
    expect(publish).toContain("source_incomplete");
    const pages = readFileSync(join(root, "app/pages/page.tsx"), "utf8");
    expect(pages).toContain('مسودة — ماتنشرتش');
  });
});
