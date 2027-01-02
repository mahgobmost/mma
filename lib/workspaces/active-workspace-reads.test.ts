// كل شاشة بتقرا المساحة النشطة، زي ما بتكتب فيها.
//
// `app/products/page.tsx` مكان فيه `workspace_id` في استعلام القراءة خالص: عضو في مساحتين شاف كتالوج
// واحد مجموع من الاتنين — «33 منتج» منها 32 من متجر و1 من متجر تاني. و`app/team/page.tsx` كان بياخد
// «أول صف عضوية» بدل المساحة المفتوحة، فبيعرض فريق متجر تاني، واللابل جنب اسم المالك «بدون دور محدد».
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const products = readFileSync(join(process.cwd(), "app/products/page.tsx"), "utf8");
const team = readFileSync(join(process.cwd(), "app/team/page.tsx"), "utf8");

describe("القراءة على المساحة النشطة", () => {
  it("كتالوج المنتجات مقفول على مساحة واحدة", () => {
    const load = products.slice(products.indexOf("const load = useCallback"), products.indexOf("useEffect(() => {\n    void load();"));
    expect(load).toContain('.eq("workspace_id", workspaceId)');
    // Nothing is read before the workspace is known.
    expect(load).toContain("if (!workspaceId) return;");
    // The workspace is resolved once, from the memberships — not from the rows on screen.
    expect(products).toContain("pickActive(workspaces, chosenWorkspace())");
    // The list follows every filter in the link, so a new one belongs in this array: `tag` was added
    // with the product tags (migration 0190) and the read had to follow it, or the screen would show a
    // filter that changes nothing.
    expect(products).toContain("}, [workspaceId, query, status, min, max, collection, tag, low]);");
  });

  it("الفريق بياخد المساحة المفتوحة، مش أول صف عضوية", () => {
    expect(team).toContain("pickActive(workspaces, chosenWorkspace())");
    expect(team).not.toContain('select("workspace_id").is("deleted_at", null).limit(1)');
  });

  it("دور العضو في المنظمة بيتقرا لصاحبه، مش لأول واحد في الجدول", () => {
    const mine = team.slice(team.indexOf('.select("role_key")'));
    expect(mine.slice(0, 400)).toContain('.eq("user_id"');
  });
});
