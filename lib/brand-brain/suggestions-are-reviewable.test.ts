// «حيطة اقتراحات» محدش بيفتحها: ٢٠ مرحلة × كام حقل = قايمة طويلة بتقفل الشاشة. الشكل: مجموعة واحدة بعددها،
// القايمة بتتفتح بالطلب، كل اقتراح سطر واحد بمصدره، والقيم اللي المستخدم كتبها في قسم منفصل.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ui = readFileSync(join(process.cwd(), "components/brand-brain/suggestions.tsx"), "utf8");

describe("الاقتراحات معروضة للمراجعة", () => {
  it("مجموعة واحدة بعددها فوق، والقايمة مقفولة لحد ما تطلب", () => {
    expect(ui).toContain("النظام لقى");
    expect(ui).toContain("useState(false)");
    expect(ui).toContain("راجعهم");
  });

  it("ومرتبة بأثر الحقول الأساسية الأول", () => {
    expect(ui).toContain("REQUIRED_FIELDS");
    expect(ui).toContain("byImpact");
  });

  it("وقرار جماعي وقرار فردي", () => {
    expect(ui).toContain("اقبل كل الاقتراحات في القسم ده");
    expect(ui).toContain("ارفضهم");
    expect(ui).toContain("decide(row, true)");
    expect(ui).toContain("decide(row, false)");
  });

  it("وسطر واحد لكل اقتراح فيه الحقل والحالي والمقترح والوسم والثقة والمصدر", () => {
    for (const part of ["field_label_ar", "current_value", "suggested_value", "TAG_LABEL", "confidence", "source_note"]) {
      expect(ui).toContain(part);
    }
  });

  it("والقيم اللي المستخدم كتبها في قسم منفصل", () => {
    expect(ui).toContain("مش بنكتب فوق حاجة كتبتها");
  });

  it("والبراند برين مابيتقفلش: المكوّن مش بيرندر بدل الحقول", () => {
    const page = readFileSync(join(process.cwd(), "app/project/page.tsx"), "utf8");
    expect(page).toContain("<BrainSuggestions");
    // الحقول لسه بتترندر بعد الاقتراحات في نفس الشاشة.
    expect(page.indexOf("<BrainSuggestions")).toBeLessThan(page.indexOf("sections.length === 0"));
  });

  it("والقرار بيتكتب ويقرا الصف الراجع", () => {
    expect(ui).toContain('rpc("bb_write"');
    expect(ui).toContain('.eq("status", "pending")');
    expect(ui).toContain('.select("id")');
  });
});

describe("قبول الاقتراح مايخفّضش تصنيف المستخدم", () => {
  it("القيمة الجديدة تاخد وسم المستخدم لو الحقل مكتوب بإيده", () => {
    expect(ui).toContain('kept?.author === "user"');
    expect(ui).toContain("userTag ??");
  });

  it("والقبول بيقول إنه حصل", () => {
    expect(ui).toContain("اتحفظ:");
  });
});
