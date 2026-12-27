// The description reads in three shapes now. This test holds them to the three promises the shape
// makes: the page as it ships does not move a byte, an empty block never becomes a tab, and the tabs
// are a real tab list a thumb and a keyboard can both drive.
//
// Two traps this file fell into once and now avoids by construction: the tab count is read from the
// buttons, not from every `role="tab"` in the page (the switcher's own script names the selector, and
// counting it made four tabs out of three); and the page is rendered through `applyCopyOverrides`, the
// way the editor renders it, so a text field set here actually reaches the page.
import { describe, expect, it } from "vitest";
import { renderLanding } from "./render-options";
import { applyCopyOverrides, bankFromSlots } from "./copy";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "سيروم فيتامين سي",
  brand: "XTStores",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg"],
  bundles: [{ qty: 2, price: 1200, label: "قطعتين" }],
  trust: ["شحن مجاني", "الدفع عند الاستلام"],
  specs: [{ label: "الحجم", value: "٣٠ مل" }],
  inBox: ["الزجاجة", "القطارة"],
  governorates: ["القاهرة"],
  freeShipping: true,
  cod: true,
  returnDays: 14,
  warranty: "ضمان سنة",
  rating: { value: 4.7, count: 3 },
  stock: 7,
};

const copy: LandingCopy = {
  headline: "عنوان",
  subhead: "سطر",
  benefits: ["ميزة أولى", "ميزة تانية"],
  faqs: [{ q: "سؤال؟", a: "جواب." }],
  ctas: ["اطلبي"],
  closing: "اقفلي",
};

type Values = Record<string, string | number | boolean | string[]>;

function page(values: Values, f: ProductFacts = facts, c: LandingCopy = copy): string {
  const slots = applyCopyOverrides(c, values);
  return renderLanding(f, slots, bankFromSlots(slots, f), values as never).html;
}

/** The description section on its own, whatever attributes the page puts on it. */
function details(html: string): string {
  const at = html.indexOf('class="details"');
  if (at < 0) return "";
  const start = html.lastIndexOf("<section", at);
  return html.slice(start, html.indexOf("</section>", at) + 10);
}

/** The tabs, read from the buttons themselves. */
const tabButtons = (html: string): string[] => [...html.matchAll(/<button type="button" role="tab"[^>]*>([^<]*)<\/button>/g)].map((m) => m[1] ?? "");

describe("the description in three shapes", () => {
  it("leaves the shipped page exactly as it was when no shape is chosen", () => {
    const plain = details(page({}));
    const stacked = details(page({ descLayout: "stack" }));
    expect(stacked).toBe(plain);
    expect(plain).toContain('<div class="dblock"><h3>');
    expect(plain).not.toContain('role="tab"');
    expect(plain).not.toContain("<details");
  });

  it("draws one tab per block that has something to say, and none for the empty ones", () => {
    // المميزات + العلبة. «إزاي بياخده» فاضي، وسطر الاستبدال بقى فاضي في القالب: الصفحة ما بتدّعيش
    // سياسة المتجر من عندها، فمافيش تاب ضمان لحد ما التاجر يكتب السطر بنفسه.
    // الضمان موجود هنا لأن المنتج نفسه عنده «ضمان سنة» في بياناته، مش لأن القالب بيدّعي سياسة.
    expect(tabButtons(details(page({ descLayout: "tabs" })))).toEqual(["المميزات", "إيه اللي في العلبة", "الضمان والاستبدال"]);
    // وبعد ما التاجر يكتب الخطوات، بيبقى تاب تالت في مكانه الصح.
    const withHow = tabButtons(details(page({ descLayout: "tabs", x_details_howto: "خطوة أولى\nخطوة تانية" })));
    expect(withHow).toEqual(["المميزات", "إزاي بياخده", "إيه اللي في العلبة", "الضمان والاستبدال"]);
  });

  it("opens the first tab only, and points every tab at a panel that exists", () => {
    const tabs = details(page({ descLayout: "tabs" }));
    const selected = [...tabs.matchAll(/aria-selected="(true|false)"/g)].map((m) => m[1]);
    expect(selected.filter((value) => value === "true")).toHaveLength(1);
    expect(selected[0]).toBe("true");
    const controls = [...tabs.matchAll(/aria-controls="([^"]+)"/g)].map((m) => m[1] ?? "");
    expect(controls).toHaveLength(tabButtons(tabs).length);
    for (const id of controls) expect(tabs).toContain(`id="${id}"`);
    const panels = [...tabs.matchAll(/<div class="dpanel" role="tabpanel"[^>]*?( hidden)?>/g)];
    expect(panels).toHaveLength(tabButtons(tabs).length);
    expect(panels.filter((m) => m[1]).length).toBe(panels.length - 1);
    expect(tabs).not.toMatch(/<div class="dpanel"[^>]*>\s*<\/div>/);
  });

  it("scrolls sideways on a phone instead of squeezing the labels", () => {
    const tabs = details(page({ descLayout: "tabs" }));
    expect(tabs).toContain('class="dtabs"');
    expect(tabs).toContain('role="tablist"');
    const html = page({ descLayout: "tabs" });
    expect(html).toMatch(/\.dtabs\{[^}]*overflow-x:auto/);
    expect(html).toMatch(/\.dtabs button\{[^}]*min-height:44px/);
  });

  it("keeps the blocks as accordion rows, the first one open, and no tab list", () => {
    const rows = details(page({ descLayout: "accordion" }));
    expect((rows.match(/<details class="dblock"/g) ?? []).length).toBe(3);
    expect((rows.match(/<details class="dblock" open>/g) ?? []).length).toBe(1);
    expect(rows).not.toContain('role="tab"');
    expect(rows).toContain("<summary>");
  });

  it("drops a block the store has no data for, in every shape", () => {
    // الميزات والعلبة فاضيين: البلوك بيتشال قبل رسم أي شكل. الضمان بيفضل لأن سطرين الاستبدال
    // والدفع عند الاستلام نصوص الصفحة الافتراضية — والخانة الفاضية بترجّع الافتراضي، مش بتفضي السطر.
    const empty: ProductFacts = { ...facts, inBox: [], warranty: null };
    const emptyCopy: LandingCopy = { ...copy, benefits: [] };
    for (const shape of ["stack", "accordion", "tabs"]) {
      const html = details(page({ descLayout: shape }, empty, emptyCopy));
      expect(html, shape).not.toContain(">إيه اللي في العلبة<");
      expect(html, shape).not.toContain(">المميزات<");
      // ومفيش تاب ضمان كمان: السطر الافتراضي بقى فاضي، فمفيش ادعاء سياسة من غير ما المتجر يقولها.
      expect(html, shape).not.toContain(">الضمان والاستبدال<");
      if (shape === "tabs") expect(tabButtons(html)).toEqual([]);
    }
  });

  it("never prints a tab strip with nothing behind it", () => {
    // متجر لسه ما دخلش حاجة: مفيش ميزات ولا علبة ولا ضمان، وسطور السياسة في القالب بقت فاضية عشان
    // الصفحة ما تدّعيش سياسة المتجر. فالنتيجة شريط تابات فاضي — واللي ما بيتطبعش خالص.
    const bare: ProductFacts = { ...facts, inBox: [], warranty: null };
    const bareCopy: LandingCopy = { ...copy, benefits: [] };
    const tabs = details(page({ descLayout: "tabs" }, bare, bareCopy));
    expect(tabButtons(tabs)).toEqual([]);
    expect(tabs).not.toContain('role="tablist"');
    expect(tabs).not.toMatch(/<div class="dpanel"[^>]*>\s*<\/div>/);
  });

  it("is three different pages, not one page with three names", () => {
    const shapes = ["stack", "accordion", "tabs"].map((descLayout) => details(page({ descLayout })));
    expect(new Set(shapes).size).toBe(3);
  });
});
