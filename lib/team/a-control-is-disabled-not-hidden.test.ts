// «الزرار اتخبّى من الـviewer بدل ما يتعطّل» — الرسالة الغلط راحت بالهروب، مش بالإصلاح.
//
// السبب عملي: الزرار المخفي مش بيظهر في أي فحص تلقائي، فأول ما حد يغيّر الصلاحيات هيرجع يشتغل من غير
// ما حد ياخد باله. والمعطّل بيقول للمستخدم إن الشاشة موجودة وإنه مش من حقه. والصلاحية تتفحص **قبل**
// التحقق وأي نداء — مش بعده.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/landing/page.tsx"), "utf8");

describe("الصلاحية بتعطّل، مش بتخفي", () => {
  it("الشاشة بتقرا الدور", () => {
    expect(page).toContain("useTeamRole");
    expect(page).toContain("const { canEdit");
  });

  it("زرار البناء ظاهر ومعطّل لغير المسموح له، ومعه السبب", () => {
    expect(page).toContain("disabled={busy || roleLoading || !canEdit}");
    expect(page).toContain("title={canEdit ? undefined : roleWhy ?? CHECKING_ROLE}");
  });

  it("ولينك المحرر بيفضل على الشاشة معطّل بدل ما يختفي", () => {
    // الفرع اللي بيشيله (`canEdit ? <Link…> : null`) هو العيب نفسه.
    expect(page).not.toContain(": null}\n          </>");
    expect(page).toContain('aria-disabled="true"');
    expect(page).toContain("VIEWER_WHY");
  });

  it("والسبب مكتوب جنب الزرار، مش في tooltip بس", () => {
    // `title` لوحده مش سبب: على الموبايل مفيش hover، وقارئ الشاشة مابيقراهوش كسبب.
    expect(page).toContain("data-why={roleWhy ?? VIEWER_WHY}");
    expect(page).toContain("{roleWhy ?? VIEWER_WHY}");
  });

  it("والصلاحية قبل أي نداء: `build` بترفض قبل ما تكلّم السيرفر", () => {
    const buildAt = page.indexOf("async function build()");
    const guardAt = page.indexOf("if (!canEdit) {", buildAt);
    const fetchAt = page.indexOf('fetch("/api/landing/generate"', buildAt);
    expect(buildAt).toBeGreaterThan(-1);
    expect(guardAt).toBeGreaterThan(buildAt);
    expect(fetchAt).toBeGreaterThan(guardAt);
  });
});
