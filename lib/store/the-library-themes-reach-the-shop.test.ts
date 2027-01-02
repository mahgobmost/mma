// مكتبة الثيمات (`bm-*`) لازم توصل للمتجر كاملة، وكل حقل فيها يكون ليه قارئ.
//
// العطل اللي الملف ده بيمنعه: مكتبة بتوصل بـ١٩ ثيم على الورق، والـresolver بيرمي نص حقولها — فالتاجر
// بيختار ثيم ويطلع شكله زي أي ثيم تاني. والحقل اللي بيتكتب ومفيش ليه قارئ أسوأ من الحقل الغايب.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_THEMES, THEMES, THEME_ORDER } from "./themes";
import { NEW_THEMES } from "./themes-new";
import { BM_LIBRARY as LIBRARY_63 } from "@/lib/theme/library";
// `BM_LIBRARY` هنا = المكتبة الكاملة اللي المتجر بيقراها، مش نسخة الـ١٩ المدمجة.
import { BM_LIBRARY_ALL as BM_LIBRARY, BM_LIBRARY_IDS } from "./themes-library";
import { LIBRARY_DROPPED, LIBRARY_THEMES, LIBRARY_THEME_IDS } from "./themes-library-adapter";

const resolver = readFileSync(join(process.cwd(), "components/store/header-client.tsx"), "utf8");

describe("مكتبة الثيمات في المتجر", () => {
  it("كلها موجودة بالترتيب، وأسماؤها `bm-`", () => {
    // الرقم من المكتبة نفسها مش مثبّت هنا: الحارس بيمنع السقوط الصامت لثيم، مش التوسّع.
    expect(BM_LIBRARY.length).toBe(LIBRARY_63.length);
    expect(BM_LIBRARY_IDS.length).toBe(LIBRARY_63.length);
    expect(LIBRARY_THEME_IDS.length).toBe(LIBRARY_63.length);
    expect(new Set(BM_LIBRARY_IDS).size).toBe(LIBRARY_63.length);
    for (const theme of BM_LIBRARY) {
      expect(theme.id.startsWith("bm-")).toBe(true);
      expect(ALL_THEMES[theme.id]).toBeDefined();
      expect(THEME_ORDER).toContain(theme.id);
    }
    // ٨٣ = ٢٠ مبنيين + ٦٣ مكتبة. الحارس هنا يمنع السقوط الصامت، مش يمنع التوسّع.
    expect(new Set(THEME_ORDER).size).toBe(THEME_ORDER.length);
    expect(THEME_ORDER.length).toBeGreaterThanOrEqual(LIBRARY_63.length);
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
