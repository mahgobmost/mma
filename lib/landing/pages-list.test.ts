// The top bar's page picker used to show a raw id (`d14b6f96-738b-4dbe-…`), which names nothing a
// merchant recognises. These are the rules that replaced it: a page is called by the product's own
// name, then by its headline, and the currency beside it is the one the page prints.
import { describe, expect, it } from "vitest";
import { UNNAMED_PAGE, pageCurrency, pageName, pageOptions } from "./pages-list";

const page = (id: string, name: string, headline = "", currency?: string) => ({
  id,
  headline,
  body: { facts: { name, ...(currency ? { currency } : {}) }, slots: {} },
});

describe("the page picker names pages, not ids", () => {
  it("names a page by the product's own name", () => {
    expect(pageName(page("a", "ساعة T Ultra حريمي بالهدايا", "عنوان"))).toBe("ساعة T Ultra حريمي بالهدايا");
  });

  it("falls back to the headline when the page has no product name", () => {
    expect(pageName(page("a", "", "ساعة T Ultra بـ699 بدل 1300"))).toBe("ساعة T Ultra بـ699 بدل 1300");
  });

  it("falls back to a plain name when both are empty", () => {
    expect(pageName({ id: "a", headline: "  ", body: {} })).toBe(UNNAMED_PAGE);
    expect(pageName({ id: "a" })).toBe(UNNAMED_PAGE);
  });

  it("shortens a headline that is a whole sentence", () => {
    const long = "ساعة T Ultra بـ699 بدل 1300 — والشحن لحد باب البيت والدفع عند الاستلام واستبدال 14 يوم";
    const name = pageName(page("a", "", long));
    expect(name.length).toBeLessThanOrEqual(48);
    expect(name.endsWith("…")).toBe(true);
  });

  it("reads the currency the page prints, and says none rather than guessing", () => {
    expect(pageCurrency({ facts: { currency: "ج" } })).toBe("ج");
    expect(pageCurrency({ facts: {} })).toBeNull();
    expect(pageCurrency({})).toBeNull();
    expect(pageCurrency(null)).toBeNull();
    expect(pageCurrency({ facts: { currency: "   " } })).toBeNull();
  });

  it("keeps the page being edited in the list even when the read misses it", () => {
    const options = pageOptions([page("a", "ساعة", "", "ج")], "b");
    expect(options.map((option) => option.id)).toEqual(["b", "a"]);
    expect(options[0]).toEqual({ id: "b", name: UNNAMED_PAGE, currency: null });
  });

  it("keeps the read order and drops a repeated row", () => {
    const options = pageOptions([page("a", "الأولى"), page("b", "التانية"), page("a", "مكررة")], "a");
    expect(options.map((option) => option.name)).toEqual(["الأولى", "التانية"]);
  });

  it("survives a body that is not the shape it expects", () => {
    expect(pageOptions([{ id: "a", body: "not json" }, { id: "b", body: { facts: null } }]).map((option) => option.name)).toEqual([
      UNNAMED_PAGE,
      UNNAMED_PAGE,
    ]);
    expect(pageOptions(null, null)).toEqual([]);
  });
});
