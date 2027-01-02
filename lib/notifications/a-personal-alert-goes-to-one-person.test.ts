// الإشعار الموجّه لشخص مابيوصلش للفريق.
//
// العيب المقيس: شاشة الإشعارات كانت بتفلتر `user_id = me` بس (فبقت فاضية)، والـAPI اللي بيغذّي الجرس
// مافلترش خالص (فالإشعار الشخصي بقى خبر عام)، والدفع كان بيبعت إشعار الشخص لكل الأجهزة على المساحة.
// الحارس ده بيقيس القاعدة نفسها (دالة الفلتر) + إن كل قارئ بينداها.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isUuid, personalOrWorkspace } from "./audience";

const uid = "7c1f4d2a-0000-4000-8000-000000000001";
const api = readFileSync("app/api/notifications/route.ts", "utf8");
const page = readFileSync("app/notifications/page.tsx", "utf8");
const push = readFileSync("lib/push/dispatch.ts", "utf8");

describe("مين يشوف إشعار إيه", () => {
  it("الفلتر بيقرا إشعارات المساحة + إشعاراتي أنا", () => {
    expect(personalOrWorkspace(uid)).toBe(`user_id.is.null,user_id.eq.${uid}`);
  });

  it("ومعرّف مش UUID مايتحطش في نص الفلتر", () => {
    // الحقن: `.or()` نص فلتر عند PostgREST، فقيمة فيها فاصلة بتضيف شرط. القيمة هنا معرّف من الجلسة،
    // بس القاعدة في الدالة هي اللي بتحمي القارئ الجاي.
    expect(personalOrWorkspace("abc,user_id.neq.null")).toBe("user_id.is.null");
    expect(personalOrWorkspace("7c1f4d2a-0000-4000-8000-000000000001)")).toBe("user_id.is.null");
    expect(isUuid("7c1f4d2a-0000-4000-8000-000000000001")).toBe(true);
    expect(isUuid("7c1f4d2a-0000-4000-8000")).toBe(false);
  });

  it("ومن غير معرّف بيقرا إشعارات المساحة بس (مش الكل)", () => {
    // `user_id.eq.` فاضية ممكن تتقري «أي حد» — والفلتر ده هو الفرق بين خبر عام وتسريب.
    expect(personalOrWorkspace(null)).toBe("user_id.is.null");
    expect(personalOrWorkspace("")).toBe("user_id.is.null");
    expect(personalOrWorkspace(undefined)).toBe("user_id.is.null");
  });

  it("والشاشة والـAPI بينادوا نفس الدالة، مفيش فلتر مكتوب بالإيد", () => {
    expect(page).toContain("personalOrWorkspace(");
    expect(api).toContain("personalOrWorkspace(");
    // فلتر قديم مكتوب بالإيد في أي منهم = قارئ تاني بيفوّت القاعدة.
    expect(page).not.toContain("user_id.eq.${");
    expect(api).not.toContain("user_id.eq.${");
  });

  it("والعدّاد مش سقف الصفحة: عدّين على القاعدة، مش عدد صفوف `LIMIT 50`", () => {
    // العيب المقيس: مساحة فيها 77 غير مقروء، والجرس بيقول «50» لأن الرقم كان من الصفحة نفسها.
    expect(api).toContain('{ count: "exact", head: true }');
    // `!inner` إجباري: من غيره العدد بيطلع أكبر من الحقيقي (صفوف قراءة بعلاقة فاضية).
    expect(api).toContain("notifications!inner(id)");
    expect(api).toContain('referencedTable: "notifications"');
    expect(api).toMatch(/const unread = exact \? Math\.max\(0, \(totalCount\.count \?\? 0\) - \(readCount\.count \?\? 0\)\)/);
    // والفرق بين «دقيق» و«أرضية» بيبان في الرد، مش مخفي.
    expect(api).toContain("unreadExact");
  });

  it("والدفع بيبعت إشعار الشخص لأجهزته هو بس", () => {
    expect(push).toContain("if (note.userId) subsQuery = subsQuery.eq(\"user_id\", note.userId);");
    expect(push).toContain(".select(\"id,title,body,event,user_id\")");
  });
});
