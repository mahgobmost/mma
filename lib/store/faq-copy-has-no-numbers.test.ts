// The shop answered «الشحن بكام؟» with a number it could not keep.
//
// The answer was built from the cheapest rate: «الشحن بيختلف حسب المحافظة، ويبدأ من 65». True for the shop
// that had a 65, a lie for the next one — and the merchant had no field to correct it, because the sentence
// lives in the template. A number that changes per shop does not belong in a sentence the shop cannot edit.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { storeFaqs, storeFeatures } from "./sections";

const sections = readFileSync(join(process.cwd(), "lib/store/sections.ts"), "utf8");
const pages = readFileSync(join(process.cwd(), "lib/store/pages.ts"), "utf8");

const input = {
  slug: "shop",
  productCount: 3,
  shipping: { "القاهرة": 65, "الجيزة": 90 },
  offer: null,
} as never;

describe("أسئلة المتجر", () => {
  it("الشحن بيتقال من غير رقم", () => {
    const answer = storeFaqs(input).find((row) => row.q.includes("الشحن"))?.a ?? "";
    expect(answer).toContain("سعر الشحن بيتحدد حسب المحافظة");
    expect(answer).not.toMatch(/\d/);
    expect(answer).not.toContain("يبدأ من");
  });

  it("وميزة التوصيل مابتضمنش كل المحافظات ولا رقم", () => {
    const feature = storeFeatures(input).find((row) => row.title.includes("توصيل"));
    expect(feature?.title).toBe("توصيل للمحافظات");
    expect(feature?.body).toContain("سعر الشحن بيتحدد حسب المحافظة");
    expect(feature?.body).not.toMatch(/\d+ ج/);
  });

  it("ومفيش نصوص تانية بأرقام في القالب", () => {
    expect(sections).not.toContain("يبدأ من ${egp(cheapest)}");
    expect(pages).not.toContain("مابنوعدش بميعاد");
    expect(pages).toContain("مدة التوصيل بتختلف حسب المحافظة");
  });
});
