import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/notifications/page.tsx", "utf8");
const api = readFileSync("app/api/notifications/route.ts", "utf8");

describe("شاشة الإشعارات بتعرض إشعارات المتجر", () => {
  it("مفيش فلتر user_id على الإشعارات — الإشعار للمتجر مش لشخص", () => {
    // العيب المقيس: ٥٠ صف في القاعدة و«مفيش إشعارات» على الشاشة، لأن كل الصفوف `user_id = null`
    // والواجهة كانت بتفلتر بـ`.eq("user_id", uid)`.
    const readBlock = page.slice(page.indexOf('from("notifications")'), page.indexOf("if (readError)"));
    expect(readBlock).not.toContain('"user_id"');
    expect(readBlock).toContain('"workspace_id"');
  });
  it("و«مقروء» بيتقري لكل واحد من notification_reads", () => {
    expect(page).toContain('from("notification_reads")');
    expect(page).toContain("notification_id,user_id");
  });
  it("والـAPI بيقرا نفس الحاجة (المصدر واحد)", () => {
    expect(api).toContain('from("notification_reads")');
    expect(api).toContain('.eq("workspace_id", workspace.id)');
  });
});
