// الاسم اللي في المبدّل هو نفسه الـid اللي بيتبعت في الطلب.
//
// العطل المقيس (لفة التجارب): الـsidebar بيقول «qa.r6.1231 — مالك» والطلبات رايحة على `qa.scale.0101b`،
// فالتقرير بيعرض 15,973 أوردر بدل 3، والإعدادات بتقفل زرار الحفظ وتقول للمالك «دورك مش بيسمح».
// السبب: الشاشة كانت بتعرض **أقدم مساحة** لما الكوكي بتشاور على مساحة مش على قايمتها، والطلبات كانت
// بتمشي على الكوكي. مصدر واحد، ولا حالة تانية للاسم.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pickerChoice } from "./active";

const rows = [
  { id: "ws-old", name: "قديمة", role: "owner", created_at: "2026-01-01" },
  { id: "ws-new", name: "جديدة", role: "viewer", created_at: "2026-06-01" },
];

describe("المبدّل بيوري اللي بيتبعت", () => {
  it("الكوكي على مساحة على الحساب → نفس الـid", () => {
    expect(pickerChoice(rows, "ws-new")).toEqual({ id: "ws-new", known: true });
    expect(pickerChoice(rows, "ws-old")).toEqual({ id: "ws-old", known: true });
  });

  it("مفيش اختيار → أقدم مساحة، وده مش كدب", () => {
    expect(pickerChoice(rows, null)).toEqual({ id: "ws-old", known: true });
  });

  it("الكوكي على مساحة مش على الحساب → الشاشة تقولها، مش تحط غيرها", () => {
    // ده بالظبط اللي كان بيخلي الاسم يقول مساحة والفلترة على تانية.
    expect(pickerChoice(rows, "ws-ghost")).toEqual({ id: "ws-old", known: false });
  });

  it("المبدّل بيقرا الاختيار من الكوكي وبيعيد القراءة لما ترجع للتاب", () => {
    const switcher = readFileSync(join(process.cwd(), "components/workspace-switcher.tsx"), "utf8");
    expect(switcher).toContain("pickerChoice(list, chosenWorkspace())");
    expect(switcher).toContain('document.addEventListener("visibilitychange", sync)');
    expect(switcher).toContain("المساحة المختارة مش على الحساب");
  });

  it("التقرير بيبعت نفس الكوكي اللي المبدّل بيعرضها", () => {
    const page = readFileSync(join(process.cwd(), "app/reports/sales/page.tsx"), "utf8");
    expect(page).toContain("workspace=${encodeURIComponent(chosenWorkspace() ?? \"\")}");
  });

  it("`/org` بيقرا منظمة المساحة المفتوحة، مش أول منظمة", () => {
    const org = readFileSync(join(process.cwd(), "app/org/page.tsx"), "utf8");
    expect(org).toContain("activeWorkspaceId");
    expect(org).toContain('.select("organization_id")');
    expect(org).not.toContain('.order("created_at", { ascending: true }).limit(1).maybeSingle()');
  });
});
