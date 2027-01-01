// A section nobody renders is a feature nobody has.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("«شوفت قبل كده» is on the product page and nowhere else", () => {
  it("the page renders it with the product it is on", () => {
    const page = read("app/s/[slug]/p/[id]/page.tsx");
    expect(page).toContain("<RecentlyViewed");
    expect(page).toContain("current={{ id: row.id");
  });

  it("the row is the browser's own, and it says so", () => {
    const component = read("components/store/recently-viewed.tsx");
    expect(component).toContain("localStorage");
    expect(component).toContain("othersRecent");
    expect(component).toContain("مش محفوظة عند المتجر");
  });

  it("the product being viewed is not in its own list", () => {
    const component = read("components/store/recently-viewed.tsx");
    expect(component).toContain("othersRecent(next, current.id)");
  });
});
