// الحارس: عدّاد «مخفية» مايعدّش المستني.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/reviews/page.tsx", "utf8");

describe("عدّادات صفحة المراجعات", () => {
  it("مفيش حساب بالطرح من المنشور", () => {
    expect(page).not.toContain("rows.length - published.length");
  });
  it("كل حالة ليها عدّادها", () => {
    expect(page).toContain('row.status === "hidden"');
    expect(page).toContain('row.status === "pending"');
  });
  it("الوصف بيعرض التلاتة بأسمائهم", () => {
    expect(page).toContain("منشورة");
    expect(page).toContain("مستنية نشر");
    expect(page).toContain("مخفية");
  });
});
