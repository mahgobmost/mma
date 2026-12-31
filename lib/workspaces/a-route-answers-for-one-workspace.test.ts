// A route answered with every workspace the person belongs to.
//
// The screens had `activeWorkspaceId` from the start; the routes never asked. On an agency account — one
// login, one workspace per client — a list came back mixed, and a `limit` on top pushed one workspace's rows
// out of the page entirely. `notifications` was measured doing exactly that; the same read shape sat in the
// agent route (which then *wrote* into the project it found), the outputs picker, and the money reports.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chosenWorkspaceFrom } from "./server";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("المساحة النشطة في الراوتس", () => {
  it("الكوكي بتتقري من الطلب على السيرفر", () => {
    const request = new Request("https://example.test/api/x", { headers: { cookie: "a=1; mma_ws=ws-2; b=2" } });
    expect(chosenWorkspaceFrom(request)).toBe("ws-2");
    expect(chosenWorkspaceFrom(new Request("https://example.test/api/x"))).toBeNull();
    // A hand-edited cookie is not a reason to fail the request.
    expect(chosenWorkspaceFrom(new Request("https://example.test/api/x", { headers: { cookie: "mma_ws=%E0%A4%A" } }))).toBeNull();
  });

  it("الإشعارات بتتفلتر قبل الـlimit، مش بعده", () => {
    const route = read("app/api/notifications/route.ts");
    expect(route).toContain("activeWorkspaceFor(request, sb)");
    const chain = route.slice(route.indexOf('.from("notifications")'), route.indexOf(".limit(LIMIT)"));
    expect(chain).toContain('.eq("workspace_id", workspace.id)');
  });

  it("قايمة المشاريع في المخرجات بتتفلتر بالمساحة", () => {
    const route = read("app/api/outputs/route.ts");
    const at = route.indexOf('.from("projects").select("id,product_name")');
    expect(at).toBeGreaterThan(-1);
    const chain = route.slice(at, route.indexOf("\n", at) === -1 ? route.length : route.indexOf(";", at));
    expect(chain).toContain('.eq("workspace_id", workspace.id)');
  });

  it("الوكيل بياخد المشروع من المساحة النشطة — ده مسار كتابة", () => {
    const route = read("app/api/agents/route.ts");
    const at = route.indexOf('.from("projects").select("workspace_id,organization_id")');
    expect(at).toBeGreaterThan(-1);
    const chain = route.slice(at, route.indexOf(";", at));
    expect(chain).toContain('.eq("workspace_id", workspace.id)');
    // The workspace is resolved before the project, never after.
    expect(route.indexOf("activeWorkspaceFor(request, sb)")).toBeLessThan(at);
  });
});
