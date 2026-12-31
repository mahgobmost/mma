// The bar at the top of every page promised shipping to every governorate.
//
// It is the first line a visitor reads, and it is written in the template — not in the merchant's settings —
// so she could not correct it. The shop delivers to the governorates it has a price for; the bar says where
// the price comes from instead of promising all of them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const shell = readFileSync(join(process.cwd(), "components/store/header-client.tsx"), "utf8");

describe("شريط الإعلان", () => {
  it("مابيوعدش بشحن لكل المحافظات", () => {
    expect(shell).not.toContain("شحن لكل المحافظات");
    expect(shell).toContain("الشحن حسب المحافظة");
  });

  it("وسطر واحد، مش سطرين متضادين", () => {
    const bar = shell.slice(shell.indexOf('<div className="st-ann">'), shell.indexOf("</div>", shell.indexOf('<div className="st-ann">')));
    expect(bar).toContain("الدفع عند الاستلام");
    expect(bar).toContain("استرجاع خلال 14 يوم");
  });
});
