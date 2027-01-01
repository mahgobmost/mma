// الحارس: اللي التاجر كتبه في فورم المشروع بيتكتب في البراند برين فعلًا، والفشل بيتقال مش بيتبلع.
import { describe, expect, it, vi } from "vitest";
import { brainSeedsFrom, writeBrainSeeds } from "./seeds";

describe("brainSeedsFrom", () => {
  it("takes the brand name, the country, the website and the product", () => {
    const seeds = brainSeedsFrom({ product: "مكواة بخار", brand: "هوا ستور", country: "مصر", website: "https://hawa.example" });
    const keys = seeds.map((seed) => `${seed.section}.${seed.field}`);
    expect(keys).toEqual(["company.brand_name", "company.country", "company.website", "products.products"]);
    expect(seeds[0]!.value).toBe("هوا ستور");
  });

  it("uses the product name as the brand when the brand field is empty", () => {
    const seeds = brainSeedsFrom({ product: "مكواة بخار", brand: "  ", country: "مصر", website: "" });
    expect(seeds.find((seed) => seed.field === "brand_name")?.value).toBe("مكواة بخار");
  });

  it("never writes an empty field: what the merchant did not type stays missing", () => {
    const seeds = brainSeedsFrom({ product: "مكواة", brand: "", country: "", website: "" });
    expect(seeds.map((seed) => seed.field)).toEqual(["brand_name", "products"]);
  });
});

describe("writeBrainSeeds", () => {
  it("writes every seed as a FACT from the merchant, in her own words", async () => {
    const writer = vi.fn(async (_args: Record<string, string>) => ({ error: null }));
    const result = await writeBrainSeeds(writer, "p-1", brainSeedsFrom({ product: "مكواة", brand: "هوا", country: "مصر", website: "" }), "فورم المشروع");
    expect(result.written).toHaveLength(3);
    expect(result.failed).toHaveLength(0);
    const first = (writer.mock.calls[0] as unknown as [Record<string, string>])[0];
    expect(first.p_project).toBe("p-1");
    expect(first.p_tag).toBe("FACT");
    expect(first.p_author).toBe("user");
  });

  it("names the field that failed instead of swallowing it", async () => {
    const writer = vi.fn(async (args: { p_field: string }) => (args.p_field === "country" ? { error: { message: "رفضت القاعدة" } } : { error: null }));
    const result = await writeBrainSeeds(writer as never, "p-1", brainSeedsFrom({ product: "مكواة", brand: "هوا", country: "مصر", website: "" }), "فورم المشروع");
    expect(result.written).toEqual(["اسم البراند", "المنتج"]);
    expect(result.failed.map((item) => item.label)).toEqual(["البلد"]);
  });
});
