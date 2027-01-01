// الحارس: أي حاجة بتتدوس في المتجر مساحتها 44px على الأقل.
//
// اتقاس على الحي: روابط النافبار 35px · «ضيفه للسلة» 40px · لينكات الفوتر 40px. ده مش اختيار تاجر —
// ده حد أدنى، وأي قاعدة بترجّعها لتحت بتفشل.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "components/store/header-client.tsx"), "utf8");

/** أقل قيمة ارتفاع في قاعدة معيّنة. */
function minHeightOf(selector: string): number | null {
  const rule = new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
  const match = /(?:min-height|height):(\d+)px/.exec(rule);
  return match ? Number(match[1]) : null;
}

describe("مساحات اللمس", () => {
  it("روابط النافبار 44px", () => {
    const rule = /\.st-nav a\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("min-height:44px");
  });

  it("زرار الإضافة السريعة 44px", () => {
    expect(css).toContain(".st-quickadd,.st-tile-add .st-quickadd{min-height:44px;height:44px}");
  });

  it("لينكات الفوتر 44px", () => {
    const rule = /\.st-footer a\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("min-height:44px");
  });

  it("الأيقونات 44px", () => {
    expect(minHeightOf(".st-icon")).toBe(44);
  });
});
