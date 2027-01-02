// مكتبة الثيمات (`bm-*`) لازم توصل للمتجر كاملة، وكل حقل فيها يكون ليه قارئ.
//
// العطل اللي الملف ده بيمنعه: مكتبة بتوصل بـ١٩ ثيم على الورق، والـresolver بيرمي نص حقولها — فالتاجر
// بيختار ثيم ويطلع شكله زي أي ثيم تاني. والحقل اللي بيتكتب ومفيش ليه قارئ أسوأ من الحقل الغايب.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_THEMES, THEMES, THEME_ORDER } from "./themes";
import { NEW_THEMES } from "./themes-new";
import { BM_LIBRARY } from "./themes-library";
import { LIBRARY_DROPPED, LIBRARY_THEMES } from "./themes-library-adapter";

const resolver = readFileSync(join(process.cwd(), "components/store/header-client.tsx"), "utf8");

describe("مكتبة الثيمات في المتجر", () => {
  it("كلها موجودة بالترتيب، وأسماؤها `bm-`", () => {
    expect(BM_LIBRARY.length).toBe(19);
    for (const theme of BM_LIBRARY) {
      expect(theme.id.startsWith("bm-")).toBe(true);
      expect(ALL_THEMES[theme.id]).toBeDefined();
      expect(THEME_ORDER).toContain(theme.id);
    }
    // ٢٠ اللي قبلها + ١٩ = ٣٩ في المنتقي.
    expect(THEME_ORDER.length).toBe(39);
  });

  it("الثيمات القديمة مالمسها الجسر", () => {
    for (const id of Object.keys(THEMES)) expect(ALL_THEMES[id]).toBe(THEMES[id]);
    for (const id of Object.keys(NEW_THEMES)) expect(ALL_THEMES[id]).toBe(NEW_THEMES[id]);
  });

  it("كل حقل في المكتبة إما متحوّل أو معلن إنه مالوش قارئ", () => {
    // حقل المكتبة → الحقل اللي بيقابله في المتجر. `space` بيبقى `sectionSpace`، و`priceAccent` بيظهر
    // في الثيم اللي بيطلبه بس — فالمقارنة بكل الحقول اللي ظهرت في أي ثيم من المكتبة.
    const MAPPED_TO: Record<string, string> = { space: "sectionSpace" };
    const mapped = new Set(Object.values(LIBRARY_THEMES).flatMap((theme) => Object.keys(theme)));
    const dropped = new Set(Object.keys(LIBRARY_DROPPED));
    const libraryFields = new Set(BM_LIBRARY.flatMap((theme) => Object.keys(theme)));
    const unhandled = [...libraryFields].filter((field) => !mapped.has(MAPPED_TO[field] ?? field) && !dropped.has(field));
    expect(unhandled).toEqual([]);
    // والمسكوت عنه مكتوب: كل حقل معلن له سبب بالعربي.
    for (const reason of Object.values(LIBRARY_DROPPED)) expect(reason.length).toBeGreaterThan(10);
  });

  it("`priceAccent` بيوصل للشاشة: الأسعار بالأكسنت لما الثيم يطلبه، وبالحبر لو ماطلبهوش", () => {
    expect(resolver).toContain("--st-price:${theme.priceAccent ? theme.accent : theme.ink}");
    expect(resolver).toContain(".st-tile-price{display:block;font-size:19px;font-weight:800;letter-spacing:0;line-height:1.2;margin-top:6px;color:var(--st-price)");
    expect(resolver).toContain(".st-price-now{font-size:15px;font-weight:800;color:var(--st-price)");
    // والثيم اللي بيطلبه موجود فعلًا في المكتبة (وإلا الحقل ميت).
    expect(BM_LIBRARY.filter((theme) => theme.priceAccent).map((theme) => theme.id)).toContain("bm-tayar");
  });
});
