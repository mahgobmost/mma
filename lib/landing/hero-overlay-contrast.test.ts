// The hero's overlay shape prints white words on a dark plate. The per-element colour pickers are
// written for the light page, and their rules are direct rules on the element — so a headline the
// merchant tinted dark won the cascade and landed on the plate at 1.1:1, unreadable.
//
// This test does not trust a rule's existence: it reads the page's own stylesheet, resolves which
// `color` actually wins for the headline and the price inside the overlay, and fails unless the winner
// is light. A rule that exists but loses the cascade would pass a "the CSS contains #fff" check and
// still ship an unreadable page.
import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "ساعة T Ultra",
  brand: "XTStores",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg"],
  bundles: [],
  trust: ["شحن مجاني"],
  specs: [{ label: "الحجم", value: "44" }],
  inBox: ["الساعة"],
  governorates: ["القاهرة"],
  freeShipping: true,
  cod: true,
  returnDays: 14,
  stock: 7,
};

const copy: LandingCopy = {
  headline: "ساعة T Ultra",
  subhead: "ساعة بشاشة كبيرة",
  benefits: ["ب"],
  faqs: [{ q: "س", a: "ج" }],
  ctas: ["اطلبيها"],
  closing: "اطلبيها النهاردة",
};

const bank = { headline: ["ساعة"], subhead: ["ساعة"], offer: ["عرض"], cta: ["اطلبيها"], trust: ["ث"], closing: ["اطلبيها"] };

type Node = { tag: string; classes: string[] };

const rule = /([^{}@]+)\{([^{}]*)\}/g;

/** Every plain rule in the page's own stylesheet, in source order. */
function rules(css: string): Array<{ selector: string; decls: string; order: number }> {
  const out: Array<{ selector: string; decls: string; order: number }> = [];
  let match: RegExpExecArray | null;
  let order = 0;
  while ((match = rule.exec(css)) !== null) {
    out.push({ selector: match[1]!.trim(), decls: match[2]!, order: order++ });
  }
  return out;
}

function specificity(selector: string): number {
  const ids = (selector.match(/#[\w-]+/g) ?? []).length;
  const classes = (selector.match(/\.[\w-]+/g) ?? []).length + (selector.match(/\[[^\]]+\]/g) ?? []).length;
  const tags = selector
    .replace(/[.#][\w-]+/g, " ")
    .replace(/\[[^\]]+\]/g, " ")
    .split(/\s+/)
    .filter((part) => /^[a-zA-Z][\w-]*$/.test(part) && part !== "*").length;
  return ids * 10000 + classes * 100 + tags;
}

/** Does a descendant-only selector match this element, walking up through its ancestors? */
function matches(selector: string, chain: Node[]): boolean {
  const tokens = selector.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  let at = chain.length - 1;
  for (let token = tokens.length - 1; token >= 0; token -= 1) {
    const part = tokens[token]!;
    const wanted = part.match(/[.#]?[\w-]+/g) ?? [];
    let found = false;
    while (at >= 0) {
      const node = chain[at]!;
      const ok = wanted.every((bit) =>
        bit.startsWith(".") ? node.classes.includes(bit.slice(1)) : bit.startsWith("#") ? false : node.tag === bit,
      );
      at -= 1;
      if (ok) {
        found = true;
        break;
      }
    }
    if (!found) return false;
  }
  return true;
}

/** The colour the cascade actually gives this element. */
function winningColour(css: string, chain: Node[]): string {
  let best: { weight: number; order: number; value: string } | null = null;
  for (const entry of rules(css)) {
    for (const selector of entry.selector.split(",")) {
      if (!matches(selector, chain)) continue;
      const decl = /(?:^|;)\s*color\s*:\s*([^;]+)/.exec(entry.decls);
      if (!decl) continue;
      const weight = specificity(selector) + (/!important/.test(decl[1]!) ? 1000000 : 0);
      if (!best || weight > best.weight || (weight === best.weight && entry.order > best.order)) {
        best = { weight, order: entry.order, value: decl[1]!.replace(/!important/, "").trim() };
      }
    }
  }
  return best?.value ?? "";
}

/** How light a colour is, 0 (black) to 1 (white). */
function luminance(colour: string): number {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim());
  const rgb = /rgba?\(([^)]+)\)/i.exec(colour.trim());
  let parts: number[];
  if (hex) {
    const value = hex[1]!;
    parts =
      value.length === 3
        ? value.split("").map((c) => parseInt(c + c, 16))
        : [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16));
  } else if (rgb) {
    parts = rgb[1]!.split(",").slice(0, 3).map((part) => Number(part.trim()));
  } else if (colour.trim() === "white") {
    parts = [255, 255, 255];
  } else {
    return 0;
  }
  const [r, g, b] = parts.map((part) => {
    const channel = Math.max(0, Math.min(255, part)) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const render = (options: Partial<RenderOptions>) => renderLanding(facts, copy, bank, { offerEndsAt: "2099-12-31", ...options }).html;
const styleOf = (html: string) => html.slice(html.indexOf("<style>") + 7, html.indexOf("</style>"));

const chainFor = (leaf: Node, shape: string, extra: Node[] = []): Node[] => [
  { tag: "body", classes: [] },
  { tag: "section", classes: ["hero", `hero-${shape}`] },
  { tag: "div", classes: ["hero-copy"] },
  ...extra,
  leaf,
];
const price: Node = { tag: "div", classes: ["price"] };

describe("the overlay hero keeps its words readable", () => {
  it("wins the cascade for the headline even when the merchant tinted it dark", () => {
    const html = render({ hero: "overlay", h1Color: "#0b1220" });
    const css = styleOf(html);
    // The picker's own rule is in the page — the point is that the plate's colour beats it.
    expect(css).toMatch(/h1\{[^}]*color:#0b1220/);
    const colour = winningColour(css, chainFor({ tag: "h1", classes: [] }, "overlay"));
    expect(luminance(colour)).toBeGreaterThan(0.8);
  });

  it("wins the cascade for the price the same way", () => {
    const html = render({ hero: "overlay", priceNow: "#0b1220" });
    const css = styleOf(html);
    // The picker writes a variable, and the element rule reads it: the plate's own rule has to beat
    // that element rule, not the variable.
    expect(css).toContain("--priceNow:#0b1220");
    const colour = winningColour(css, chainFor({ tag: "span", classes: ["now"] }, "overlay", [price]));
    expect(luminance(colour)).toBeGreaterThan(0.8);
  });

  it("does not leak the plate's colours into the light hero shapes", () => {
    // The merchant's own dark headline must stay dark on the light page: the fix belongs to the
    // overlay, and a rule that reached every shape would be the same bug in the other direction.
    const colour = winningColour(styleOf(render({ hero: "split", h1Color: "#0b1220" })), chainFor({ tag: "h1", classes: [] }, "split"));
    expect(colour).not.toBe("#fff");
    expect(luminance(colour)).toBeLessThan(0.5);
  });
});
