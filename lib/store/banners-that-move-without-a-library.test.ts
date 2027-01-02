// The store template had no slider at all: one hero picture and no way to say more.
//
// The landing editor carries a slider section, but the shop page is its own composition and is not built
// from the editor's sections — so the control existed on one screen and the shop on another. A merchant
// running a sale had nowhere to put it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_BANNERS, bannersToSave, hasBanners, readBanners } from "./banners";

const slider = readFileSync(join(process.cwd(), "components/store/hero-slider.tsx"), "utf8");
const page = readFileSync(join(process.cwd(), "app/s/[slug]/page.tsx"), "utf8");

describe("banners", () => {
  it("reads only the ones the merchant filled in", () => {
    const banners = readBanners({
      banners: [
        { image: "https://x/1.jpg", title: "عرض", line: "خصم 20%", cta: "اطلب", href: "/s/x/cart" },
        { image: "", title: "بلا صورة" },
        { title: "بلا صورة خالص" },
      ],
    });
    expect(banners).toHaveLength(1);
    expect(banners[0]).toEqual({ image: "https://x/1.jpg", title: "عرض", alt: null, decorative: false, line: "خصم 20%", cta: "اطلب", href: "/s/x/cart" });
  });

  it("keeps a button only when it has words and a place to go", () => {
    const [noHref] = readBanners({ banners: [{ image: "a.jpg", cta: "اطلب" }] });
    expect(noHref?.cta).toBeNull();
    expect(noHref?.href).toBeNull();
  });

  it("stops at four, and answers nothing for a page that never wrote any", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ image: `p${i}.jpg` }));
    expect(readBanners({ banners: many })).toHaveLength(MAX_BANNERS);
    expect(readBanners({})).toEqual([]);
    expect(readBanners(null)).toEqual([]);
    expect(hasBanners({ banners: [{ image: "x.jpg" }] })).toBe(true);
  });
});

describe("the slider itself", () => {
  it("moves in CSS, with no carousel library", () => {
    expect(slider).toContain("transition:transform");
    expect(slider).not.toMatch(/from "(react-)?slick|swiper|embla|keen-slider"/);
  });

  it("stands still for anyone who asked their system for less motion", () => {
    expect(slider).toContain("prefers-reduced-motion: reduce");
    expect(slider).toContain("transition:none");
    // Autoplay is off in that case: the banners change only when a dot is pressed.
    expect(slider).toContain("if (still || count < 2) return;");
  });

  it("is a slider only when there are banners; otherwise the single picture stays", () => {
    expect(page).toContain("readBanners(store.body?.options)");
    // البانر بيغلب الصورة المفردة، **والنص اللي كتبه التاجر بيغلب البانر**: الحقل الميت اللي بقى حيّ.
    expect(page).toContain("{banners.length && !heroHasCopy ? (");
    expect(page).toContain("heroHasCopy");
    expect(page).toContain("<HeroSlider banners={banners} theme={theme} brand={brand} />");
  });
});

describe("what the editor saves", () => {
  it("drops the empty row the form leaves behind, and keeps the rest as written", () => {
    const saved = bannersToSave([
      { image: "a.jpg", title: "عرض", line: "خصم", cta: "اطلب", href: "/cart" },
      { image: "", title: "لسه بيكتب" },
      { image: "b.jpg", cta: "اطلب" },
    ]);
    expect(saved).toEqual([
      { image: "a.jpg", title: "عرض", line: "خصم", cta: "اطلب", href: "/cart" },
      { image: "b.jpg" },
    ]);
  });

  it("saves what the shop will render, so a reload shows the same thing", () => {
    const saved = bannersToSave([{ image: " a.jpg ", title: " عنوان " }]);
    expect(saved).toEqual([{ image: "a.jpg", title: "عنوان" }]);
    expect(readBanners({ banners: saved })).toEqual([{ image: "a.jpg", title: "عنوان", alt: null, decorative: false, line: null, cta: null, href: null }]);
  });

  it("stops at four and answers nothing for garbage", () => {
    expect(bannersToSave(Array.from({ length: 7 }, (_, i) => ({ image: `p${i}.jpg` })))).toHaveLength(MAX_BANNERS);
    expect(bannersToSave(null)).toEqual([]);
    expect(bannersToSave("nope")).toEqual([]);
  });
});
