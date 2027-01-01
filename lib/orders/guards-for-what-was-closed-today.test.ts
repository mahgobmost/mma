// أربع حراس للأربع عيوب اللي اتقفلوا من غير حارس. القاعدة من هنا ورايح: العيب مايتعلّمش مقفول غير لما
// يبقى معاه حارس بيفشل لو رجع.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("حراس الأربعة", () => {
  it("ديالوج «الحالة نهائية» ليه مخرج («تمام») في الصفحة والقايمة", () => {
    const order = read("app/orders/[id]/page.tsx");
    const list = read("app/orders/page.tsx");
    // الحالة اللي مفيش فيها أي زرار = مودال مقفول على المستخدم. المخرج لازم يكون جوّا الرسالة نفسها.
    expect(order).toMatch(/الحالة نهائية[\s\S]{0,400}تمام<\/button>/);
    expect(list).toMatch(/دي حالة نهائية[\s\S]{0,400}تمام<\/button>/);
  });

  it("تعديل الأوردر: الحقول الناقصة بتتعلّم والفوكس بيروح لأول واحد", () => {
    const page = read("app/orders/[id]/edit/page.tsx");
    expect(page).toContain('invalid={bad.includes("name")}');
    expect(page).toContain('invalid={bad.includes("phone")}');
    expect(page).toContain('invalid={bad.includes("address")}');
    expect(page).toContain('[aria-invalid="true"]');
  });

  it("كارت التحصيل مايكرّرش الرقم: الرقم فوق، والشرح من غيره", () => {
    const dashboard = read("app/dashboard/page.tsx");
    // المبلغ كان بيتكتب مرتين (القيمة + أول السطر). السطر بقى شرح: عدد الأوردرات ومع المندوب والمردود.
    // الاسم بقى من `lib/reports/money-labels.ts` (كارت «الفلوس اللي دخلت»)، والقاعدة زي ما هي:
    // الرقم فوق، والشرح من غيره.
    const at = dashboard.indexOf('moneyLabel("collected")');
    expect(at).toBeGreaterThan(-1);
    const note = dashboard.slice(at, at + 700);
    expect(note).not.toContain("collectedGross");
    expect(note).toContain("أوردر متحصّل في الفترة");
  });

  it("حقل التحصيل بيفتح بالإجمالي، مش فاضي", () => {
    const page = read("app/orders/[id]/page.tsx");
    expect(page).toMatch(/setCollectedDraft\([\s\S]{0,300}String\(row\.total\)/);
    expect(page).toContain("e.currentTarget.select()");
  });
});
