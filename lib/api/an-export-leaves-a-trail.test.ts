// «نزّل بياناتي» قراية كاملة لحساب: أوردرات وعملاء وسلال وتقييمات وسجل تدقيق.
//
// من غير صف في السجل، السؤال اللي البند بيسأله — مين قرأ أو صدّر بيانات العملاء وامتى — مالوش جواب،
// والتصدير نفسه بيبقى الحاجة الوحيدة اللي مالهاش أثر. الاختبار بيقرا الراوت ويتحقق من تلات حاجات:
// الصف بيتكتب، والكتابة بتتأكد (مش `if (!error)` بس)، وفشلها ما بيضيّعش الملف.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/account/export/route.ts"), "utf8");

describe("سجل تصدير الحساب", () => {
  it("الصف بيتكتب باسم واضح ومين عمله", () => {
    expect(source).toContain('action: "account.export"');
    expect(source).toContain('entity: "account"');
    expect(source).toContain("actorId: me.data.user.id");
    // الحصيلة في الصف: كام قسم وكام صف — السطر بيقول إيه اللي خرج، مش بس إن حد ضغط.
    expect(source).toContain("sections: summary.sections");
  });

  it("الكتابة بتتأكد من الصف الراجع، مش من `error` بس", () => {
    expect(source).toContain('.select("id")');
    expect(source).toContain("Array.isArray(audit.data) && audit.data.length > 0");
  });

  it("فشل السجل بيبان في اللوج وفي الهيدر، ومابيوقّفش التصدير", () => {
    expect(source).toContain("audit_not_written");
    expect(source).toContain('"x-mma-audited"');
    // مفيش `return` جوه فرع الفشل: الملف بينزل، والحقيقة بتتقال في الهيدر.
    const failedBranch = source.slice(source.indexOf("if (!audited)"), source.indexOf("} else {"));
    expect(failedBranch).not.toContain("return");
  });

  it("الملف المصدَّر مااتغيّرش عشان السطر", () => {
    expect(source).toContain("JSON.stringify(payload, null, 2)");
    expect(source).not.toContain("JSON.stringify({ ...payload, audited }");
  });
});
