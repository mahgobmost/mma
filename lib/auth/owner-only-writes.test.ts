// الإعدادات وأسعار الشحن للمالك بس، والزرار لازم يقول كده قبل ما يتبعت الطلب.
//
// السياسات في القاعدة (`is_workspace_owner`) بتمنع المحرر من الكتابة في `workspaces` و`settings` و
// `shipping_rates` و`landing_pages`. لو الزرار مفتوح للمحرر، الضغطة بترجع 403 ومفيش حاجة تتقرا — نفس عيب
// /inventory اللي كان الفيوَر بيدوس فيه على «عدّلي».
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const settings = readFileSync(join(process.cwd(), "app/settings/page.tsx"), "utf8");
const shipping = readFileSync(join(process.cwd(), "app/shipping/page.tsx"), "utf8");
const themes = readFileSync(join(process.cwd(), "app/themes/page.tsx"), "utf8");

describe("الحفظ للمالك", () => {
  it("الإعدادات بتستعمل canManage مش canEdit", () => {
    // canManage مش canEdit — والسبب المعروض بيجي من حالة الدور نفسها بدل جملة واحدة لكل حاجة.
    expect(settings).toContain("message: roleMessage } = useTeamRole(workspaceId)");
    expect(settings).not.toContain("canEdit: canManage");
    expect(settings).toContain("disabled={loading || roleLoading || !workspaceId || !canManage}");
  });

  it("زرار «اعملي متجرك» للمالك بس", () => {
    // الدور من المساحة المفتوحة، مش من الصفحة اللي الشاشة المفروض تعملها: تاجر جديد ماعندوش صفحة،
    // فالدور كان بيقع لـviewer والزرار الوحيد اللي بيعمل متجر كان مقفول على اللي مسموح له يعمله.
    expect(themes).toContain("useTeamRole(workspaceId)");
    expect(themes).not.toContain("useTeamRole(page?.workspace_id");
    expect(themes).toContain("disabled={roleLoading || !canManage}");
    expect(themes).toContain("إنشاء متجر للمالك بس");
    const create = themes.slice(themes.indexOf("async function createStore()"));
    expect(create.indexOf("if (!canManage)")).toBeLessThan(create.indexOf("setCreating(true)"));
  });

  it("الشحن بيسأل عن الدور قبل الحفظ، وبيقول السبب", () => {
    expect(shipping).toContain("useTeamRole(workspaceId)");
    expect(shipping).toContain("disabled={roleLoading || !canManage}");
    expect(shipping).toContain("أسعار الشحن للمالك بس");
    // The guard runs before anything is written.
    const save = shipping.slice(shipping.indexOf("const save = async () => {"));
    expect(save.indexOf("if (!canManage)")).toBeLessThan(save.indexOf('fetch("/api/store/shipping"'));
  });
});
