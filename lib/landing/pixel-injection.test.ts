// An analytics id is code in someone else's browser.
//
// The ids are written into the published page inside a `<script>`, between single quotes:
// `fbq('init','…')`. `esc` escaped `<`, `>`, `&` and `"` — not `'` — so an id containing a quote closed
// the string and the rest ran. The preview took the id straight from the query string. Both ends are
// closed now: the quote is escaped, and an id that is not its provider's shape never reaches the page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderLanding } from "@/lib/landing/render-options";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

const facts = { name: "سيروم فيتامين سي", brand: "XT", price: 699, currency: "ج.م", images: [], bundles: [], trust: [], specs: [], inBox: [], governorates: ["القاهرة"], freeShipping: true, cod: true } as never;
const copy = { headline: "سيروم فيتامين سي", subhead: "خطوة واحدة", benefits: ["أ", "ب", "ج"], faqs: [], ctas: ["اطلبي دلوقتي"], closing: "اطلبيها" } as never;
const bank = { headline: ["سيروم"], subhead: ["سطر"], offer: ["عرض"], cta: ["اطلب"], trust: ["شحن"], closing: ["اطلب"] } as never;

describe("an id that is not a pixel id", () => {
  it("does not reach the page at all", () => {
    const { html } = renderLanding(facts, copy, bank, {
      metaPixelId: "123');alert(1);//",
      tiktokPixelId: "x');alert(2);//",
      ga4Id: "G-1');alert(3);//",
    });
    expect(html).not.toContain("alert(1)");
    expect(html).not.toContain("alert(2)");
    expect(html).not.toContain("alert(3)");
    expect(html).not.toContain("fbq('init'");
  });

  it("a real id still renders", () => {
    const { html } = renderLanding(facts, copy, bank, { metaPixelId: "1234567890123456" });
    expect(html).toContain("fbq('init','1234567890123456')");
  });

  it("the escape covers the quote the ids sit between", () => {
    const source = read("lib/landing/render-options.ts");
    expect(source).toContain('.replace(/\'/g, "&#39;")');
  });

  it("the preview cleans what the query string sends", () => {
    const source = read("app/api/landing/preview/route.ts");
    expect(source).toContain("cleanPixel(");
    expect(source).toContain("cleanGa4(");
  });

  it("publishing refuses a bad id by name", () => {
    const source = read("app/api/landing/publish/route.ts");
    expect(source).toContain('code: "bad_pixel"');
    expect(source).toContain("field: pixelProblem.field");
  });
});
