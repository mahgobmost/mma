// كارت منتج واحد مايمطّطش لعرض الصفحة.
//
// العطل اللي الملف ده بيمنعه: صف «محتاج معاه حاجة؟» بمنتج واحد كان بيطلع كارت 1353×1836 على شاشة
// 1440 — صورة بحجم الصفحة، وأكبر من أي حاجة حواليها. السبب `max-width:none` على الصف القصير.
//
// الحارس بيقرا الـCSS من المكوّن نفسه ويسأل عن السقف، مش بيدوّر على اسم كلاس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const shelf = readFileSync(join(process.cwd(), "components/store/shelf.tsx"), "utf8");

describe("كارت واحد مايملاش الصفحة", () => {
  it("الصف القصير عنده سقف عرض، والسقف ≤ 400px", () => {
    const rule = /\.st-shelf-snap\.is-short>li\{([^}]*)\}/.exec(shelf);
    expect(rule, "مفيش قاعدة للصف القصير").not.toBeNull();
    const body = rule?.[1] ?? "";
    expect(body).not.toContain("max-width:none");
    const cap = Number(/max-width:(\d+)px/.exec(body)?.[1] ?? "0");
    expect(cap).toBeGreaterThan(0);
    expect(cap).toBeLessThanOrEqual(400);
  });

  it("كل كارت في الصف القصير بيسحب بنفس السقف (مفيش كارت بيكبر لوحده)", () => {
    const rule = /\.st-shelf-snap\.is-short>li\{([^}]*)\}/.exec(shelf)?.[1] ?? "";
    expect(rule).toContain("flex:1 1 0");
    expect(rule).toContain("max-width:");
  });
});
