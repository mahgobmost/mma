// راوتات الويب هوك بتفحص حق التعديل — عبر `pickWorkspace(..., true)`.
//
// حارس `every-write-checks-edit-right` بيدوّر على علامة الفحص **جوه ملف الراوت**، والراوتات دي بتاخد
// الفحص من مساعد واحد (`pickWorkspace` بنوع الكتابة). عشان كده هي في الـbaseline — والحارس ده بيثبت
// إن الفحص موجود فعلًا في المساعد، وإن كل راوت كتابة بينده بالوضع الصح. لو حد شال الفحص من المساعد،
// الراوتات كلها بتبقى بلا فحص والاختبار ده بيوقع.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const helper = readFileSync(join(process.cwd(), "lib/webhooks/route-helpers.ts"), "utf8");
const WRITE_ROUTES = ["app/api/webhooks/route.ts", "app/api/webhooks/[id]/route.ts", "app/api/webhooks/[id]/test/route.ts", "app/api/webhooks/dispatch/route.ts"];

describe("كتابة الويب هوك محتاجة تعديل", () => {
  it("المساعد بيرفض غير المحرّر بـ403", () => {
    expect(helper).toContain("canEditWorkspace(caller.caller, workspaceId)");
    expect(helper).toMatch(/fail\(403,\s*"read_only"/);
    expect(helper).toContain("write ? editable : readable");
  });

  it("كل راوت كتابة بينده بالوضع `true` (أو بيفحص بنفسه)", () => {
    const bad: string[] = [];
    for (const route of WRITE_ROUTES) {
      const source = readFileSync(join(process.cwd(), route), "utf8");
      const writes = /\.(insert|update|upsert|delete)\(/.test(source);
      if (!writes) continue;
      const guarded = /pickWorkspace\([^)]*,\s*true\s*\)/.test(source) || /canEditWorkspace\(/.test(source) || /requireEditor\(/.test(source);
      if (!guarded) bad.push(route);
    }
    expect(bad).toEqual([]);
  });
});
