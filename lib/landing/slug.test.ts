import { describe, expect, it } from "vitest";
import { checkSlug, isPageId, slugFor, slugify, transliterate } from "./slug";

describe("readable landing links", () => {
  it("turns an Arabic product name into Latin letters a person can read out", () => {
    expect(slugify("ساعة T Ultra")).toBe("sa3a-t-ultra");
    expect(slugify("سيروم فيتامين سي ٣٠ مل")).toBe("sirom-fitamin-si-30-ml");
  });

  it("keeps Latin names as they are, in lower case", () => {
    expect(slugify("Niacinamide 10% Serum")).toBe("niacinamide-10-serum");
  });

  it("never leaves punctuation, spaces or a doubled dash in the path", () => {
    expect(slugify("  ساعة — T  Ultra!! ")).toBe("sa3a-t-ultra");
    expect(slugify("a/b?c=d")).toBe("a-b-c-d");
  });

  it("falls back to the id when the name has nothing readable in it", () => {
    expect(slugFor("", "9f3c2b1a-0000-0000-0000-000000000000")).toBe("page-9f3c2b1a");
    expect(slugFor("ساعة T Ultra", "9f3c2b1a-0000-0000-0000-000000000000")).toBe("sa3a-t-ultra");
  });

  it("tells a page id from a slug", () => {
    expect(isPageId("9f3c2b1a-0000-0000-0000-000000000000")).toBe(true);
    expect(isPageId("sa3a-t-ultra")).toBe(false);
  });

  it("refuses a link that is empty, too short, or one of the app's own routes", () => {
    expect(checkSlug("").ok).toBe(false);
    expect(checkSlug("ab").ok).toBe(false);
    expect(checkSlug("studio").ok).toBe(false);
    expect(checkSlug("ساعة الترا")).toEqual({ ok: true, slug: "sa3a-altra" });
  });

  it("cuts a long name at a word instead of mid-word", () => {
    const long = slugify("عشاق الشياكة دوقي الجمال والأناقة مع ساعة الترا العصرية");
    expect(long.length).toBeLessThanOrEqual(40);
    expect(long.endsWith("-")).toBe(false);
    expect(long.startsWith("3shak")).toBe(true);
  });

  it("transliterates digits the merchant actually types", () => {
    expect(transliterate("٣٠")).toBe("30");
  });
});
