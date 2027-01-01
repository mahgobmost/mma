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
    // الجملة الحقيقية بقت بتتكوّن في `promises.ts` (والشيب في `shell.tsx`) — الحارس بيقرا مكانها،
    // مش الملف اللي كانت فيه قبل كده.
    const promises = readFileSync(join(process.cwd(), "components/store/promises.ts"), "utf8");
    expect(promises).toContain("الشحن حسب المحافظة");
    expect(promises).not.toContain("شحن لكل المحافظات");
    expect(shell).toContain("announcementLine");
  });

  // The bar used to carry «استرجاع خلال 14 يوم» written into the component. That window is the merchant's
  // setting now (see returns-window-is-a-setting.test.ts), so the bar is one composed line and this test
  // only guards the half the shop always promises.
  it("وسطر واحد، مش سطرين متضادين", () => {
    const bar = shell.slice(shell.indexOf('<div className="st-ann">'), shell.indexOf("</div>", shell.indexOf('<div className="st-ann">')));
    expect(bar).toContain("announcementLine(returnsDays)");
    expect(shell).not.toContain("استرجاع خلال 14 يوم");
  });
});
