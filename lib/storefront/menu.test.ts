import { describe, expect, it } from "vitest";
import { addMenu, MENU_LIMIT, moveMenu, pageChoices, parseMenu, removeMenu } from "./menu";

const rows = [
  { label: "الرئيسية", href: "/s/x" },
  { label: "العروض", href: "/s/x/pages/offers" },
  { label: "تواصل", href: "/s/x/pages/contact" },
];

describe("قائمة المتجر", () => {
  it("بتقرا المخزّن وبتشيل الصف الناقص", () => {
    expect(parseMenu([{ label: "أ", href: "/a" }, { label: "", href: "/b" }, { href: "/c" }, null])).toEqual([{ label: "أ", href: "/a" }]);
    expect(parseMenu("مش ليستة")).toEqual([]);
  });

  it("فوق وتحت بيحركوا صف واحد", () => {
    expect(moveMenu(rows, 1, -1).map((row) => row.label)).toEqual(["العروض", "الرئيسية", "تواصل"]);
    expect(moveMenu(rows, 0, -1).map((row) => row.label)).toEqual(["الرئيسية", "العروض", "تواصل"]);
    expect(moveMenu(rows, 2, 1).map((row) => row.label)).toEqual(["الرئيسية", "العروض", "تواصل"]);
  });

  it("نفس اللينك مرتين مش بيتضاف", () => {
    expect(addMenu(rows, { label: "الرئيسية تاني", href: "/s/x" })).toHaveLength(3);
  });

  it("الاسم الفاضي مش بيتضاف", () => {
    expect(addMenu(rows, { label: "   ", href: "/s/x/pages/new" })).toHaveLength(3);
  });

  it("السقف ١٢ لينك", () => {
    const full = Array.from({ length: MENU_LIMIT }, (_, i) => ({ label: `ل${i}`, href: `/p${i}` }));
    expect(addMenu(full, { label: "زيادة", href: "/extra" })).toHaveLength(MENU_LIMIT);
  });

  it("المسح بيشيل الصف المطلوب بس", () => {
    expect(removeMenu(rows, 1).map((row) => row.label)).toEqual(["الرئيسية", "تواصل"]);
    expect(removeMenu(rows, 9)).toHaveLength(3);
  });

  it("اختيارات الصفحات بتبني لينكات المتجر", () => {
    const choices = pageChoices("nour", [{ key: "about", title: "من نحن" }]);
    expect(choices[0]).toEqual({ label: "المتجر", href: "/s/nour" });
    expect(choices[1]).toEqual({ label: "من نحن", href: "/s/nour/pages/about" });
  });
});
