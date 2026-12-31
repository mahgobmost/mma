// The merchant sets her Meta pixel in the store's settings. Her ads point at `/l/<id>`.
//
// The storefront builds every page on request and injects the ids she saved. A landing page is HTML stored
// at publish time, and it carried `options.metaPixelId` — the builder's own field, which the store settings
// never write. So the shop reported nothing from the pages her money was spent on.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pixelScripts } from "./pixels";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const page = "<html><head><title>x</title></head><body>hi</body></html>";

describe("بيكسل المتجر بيوصل صفحة الهبوط", () => {
  it("بيتحقن في الـhead، بالأرقام اللي التاجر حفظها", () => {
    const out = pixelScripts({ meta: "1234567890123456" }, page);
    expect(out).toContain("fbq('init','1234567890123456')");
    expect(out.indexOf("fbq('init'")).toBeLessThan(out.indexOf("</head>"));
  });

  it("صفحة منشورة ومعاها بيكسلها مابتتحسبش مرتين", () => {
    const published = "<html><head><script>fbq('init','1234567890123456');</script></head><body></body></html>";
    expect(pixelScripts({ meta: "1234567890123456" }, published)).toBe(published);
  });

  it("مفيش بيكسل، مفيش سكربت", () => {
    expect(pixelScripts({}, page)).toBe(page);
    expect(pixelScripts(null, page)).toBe(page);
  });

  it("الراوت بيقرا بيكسل المتجر من صفحة المتجر نفسها، مش من مفتاح الباني", () => {
    const route = read("app/l/[id]/route.ts");
    expect(route).toContain("pixelScripts(shopPixels, page)");
    expect(route).toContain("pixelsOfShop");
    expect(route).toContain('not("body->>slug", "is", null)');
    // والقراية من `options.pixels` بتاع إعدادات المتجر، مش من خانة الباني.
    expect(route).toContain("row?.body?.options?.pixels");
    expect(route).not.toMatch(/options\?\.metaPixelId|body\?\.metaPixelId/);
  });
});
