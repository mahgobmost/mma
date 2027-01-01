// الدرج بيتعلّق على شمال الشاشة، وبعرض ٣٤٠px.
//
// المرجع بيقول `#CartDrawer { left: 0; right: auto; width: 340px }`. الخاصية المنطقية `inset-inline-end`
// بتتقري في RTL كـ«الشمال» وبره RTL كـ«اليمين»، فالدرج اللي بيعتمد عليها بيغيّر مكانه لو اتجاه الصفحة
// اتغيّر — وده مش قرار المتجر. `left` صريح: الجهة ثابتة، واللي بيقلب مع الاتجاه هو القائمة والفلترة بس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const drawer = readFileSync(join(process.cwd(), "components/store/cart-drawer.tsx"), "utf8");
const menu = readFileSync(join(process.cwd(), "components/store/menu-drawer.tsx"), "utf8");

/** الستايل بتاع اللوحة نفسها، مش أي ستايل في الملف. */
const panelStyle = /style=\{\{\s*position: "fixed"[^}]*\}/.exec(drawer)?.[0] ?? "";

describe("جهة درج السلة", () => {
  it("ملزوق في الشمال بـ`left` صريح، مش بخاصية منطقية", () => {
    expect(panelStyle).toContain("left: 0");
    expect(panelStyle).not.toContain("insetInlineStart");
    expect(panelStyle).not.toContain("insetInlineEnd");
    expect(panelStyle).not.toContain("right: 0");
  });

  it("عرضه ٣٤٠px على الشاشة الكبيرة، وعرض الشاشة على الموبايل", () => {
    expect(panelStyle).toContain('width: "min(100vw, 340px)"');
  });

  it("الظل والانزلاق على نفس الجهة: بييجي من الشمال", () => {
    // ظل بيتقري على اليمين معناه لوحة معلّقة على اليمين، وحركة من +12px معناها انزلاق من اليمين.
    expect(panelStyle).toContain("8px 0 32px");
    expect(drawer).toContain("translateX(-12px)");
  });

  it("قائمة الموبايل على اليمين — الاتنين مش نفس الجهة", () => {
    // الدرج بياخد جهته من CSS (`.st-menu-panel{...right:0...}`)، مش من style object — الفحص بيتقبل الاتنين.
    expect(menu).toMatch(/right:\s*0/);
    expect(menu).not.toMatch(/left:\s*0/);
  });
});
