// «Night Cream 50 ml × 1 × 1».
//
// The return line printed the item's title and then its quantity, and a stored title can already carry the
// quantity: the form fills it from the order's `bundle`, which is written as «name × qty». So the count was
// said twice, on the one screen where the merchant is counting what came back.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stripQuantity } from "./return-caps";

const source = readFileSync(join(process.cwd(), "app/returns/page.tsx"), "utf8");

describe("سطر المرتجع", () => {
  it("الكمية بتتشال من الاسم قبل ما تتقال", () => {
    expect(stripQuantity("Night Cream 50 ml × 1")).toBe("Night Cream 50 ml");
    expect(stripQuantity("T Ultra × 3")).toBe("T Ultra");
    expect(stripQuantity("ساعة")).toBe("ساعة");
  });

  it("الشاشة بتحط الكمية مرة واحدة", () => {
    expect(source).toContain("{stripQuantity(item.title) || item.title} × {item.quantity}");
    // The raw title is not printed next to the count anywhere.
    expect(source).not.toContain("{item.title} × {item.quantity}");
  });
});
