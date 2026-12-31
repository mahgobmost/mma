// The slider existed and nobody could fill it: the banners live in the page's body and no screen wrote
// that key. A feature a merchant cannot reach is a feature that does not exist.
//
// This is the form only. The screen that shows it belongs to the pages owner — the call is written at
// the bottom of this file so it can be dropped in without reading the component.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { draftsFrom } from "./store-banners";
import { bannersToSave, readBanners } from "../../lib/store/banners";

const form = readFileSync(join(process.cwd(), "app/themes/store-banners.tsx"), "utf8");

describe("the banners form", () => {
  it("is one form with the four fields the shop draws", () => {
    for (const label of ["رابط الصورة", "العنوان", "سطر تحت العنوان", "كلام الزرار", "الزرار يودّي فين"]) {
      expect(form).toContain(label);
    }
  });

  it("stops at four banners and can reorder them", () => {
    expect(form).toContain("rows.length >= MAX_BANNERS");
    expect(form).toContain("لفوق");
    expect(form).toContain("لتحت");
  });

  it("reads a saved page into the form and writes it back the way the shop renders it", () => {
    const saved = readBanners({ banners: [{ image: "a.jpg", title: "عرض", cta: "اطلب", href: "/cart" }] });
    const drafts = draftsFrom(saved);
    expect(drafts).toEqual([{ image: "a.jpg", title: "عرض", line: "", cta: "اطلب", href: "/cart" }]);
    expect(bannersToSave(drafts)).toEqual([{ image: "a.jpg", title: "عرض", cta: "اطلب", href: "/cart" }]);
  });

  it("names the one place it is mounted, so the screen owner has the call", () => {
    // Inside the customiser section of app/themes/page.tsx, next to the theme editor:
    //   <StoreBanners value={banners} onChange={setBanners} saving={saving !== null}
    //     onSave={() => void saveBanners()} previewHref={page?.slug ? `/s/${page.slug}` : undefined} />
    // with `banners` from `draftsFrom(readBanners(body.options))` and `saveBanners` writing
    // `{ ...body, options: { ...body.options, banners: bannersToSave(banners) } }`.
    expect(form).toContain("export function StoreBanners");
    expect(form).toContain("onSave: () => void;");
  });
});
