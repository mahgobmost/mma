// A failed save told the merchant «قراية الصفحة فشلت — جرّب تحديث الصفحة», which names a read she never asked
// for and throws away what she typed. The two vocabularies are separate now.
import { describe, expect, it } from "vitest";
import { humanWriteError } from "./error-text";

describe("رسالة الحفظ", () => {
  it("بتقول «الحفظ مامشيش» ومابتطلبش تحديث الصفحة", () => {
    const said = humanWriteError(new Error("some unexpected database thing"));
    expect(said).toContain("الحفظ مامشيش");
    expect(said).not.toContain("حدّث");
  });

  it("والنت المقطوع بيرجع بالحفظ، مش بالقراية", () => {
    const said = humanWriteError(new Error("Failed to fetch"));
    expect(said).toContain("الحفظ مامشى");
    expect(said).toContain("اللي كتبته لسه على الشاشة");
    expect(said).not.toContain("بنقرا");
  });

  it("والجلسة المنتهية بتقول إن اللي كتبه لسه مكانه", () => {
    expect(humanWriteError(new Error("JWT expired"))).toContain("اللي كتبته لسه على الشاشة");
  });

  it("والرسالة العربية من السيرفر بتتعرض زي ما هي", () => {
    expect(humanWriteError(new Error("الخطة مش معتمدة — اعتمدها الأول"))).toBe("الخطة مش معتمدة — اعتمدها الأول");
  });

  it("والرفض بالصلاحية بيقول السبب", () => {
    expect(humanWriteError(new Error("new row violates row-level security policy"))).toContain("مش من حقك");
  });
});
