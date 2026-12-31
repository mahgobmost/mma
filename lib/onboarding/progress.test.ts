// Two screens, three numbers, one workspace.
//
// The dashboard said «3 من 4» — the shop path. The onboarding screen said «1 من 5 خطوات · 20%» — the build
// path — and showed «3 من 4» in its own shop section. Each figure was true of a different list, and a person
// reading them cannot tell which one describes the account. One function computes all of them now.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { workspaceProgress } from "./progress";

const root = process.cwd();
const build = [{ done: true }, { done: false }, { done: false }, { done: false }, { done: false }];
const shop = [{ done: true }, { done: true }, { done: true }, { done: false }];

describe("تقدّم المساحة", () => {
  it("كل مجموعة بتتحسب من خطواتها", () => {
    const progress = workspaceProgress(build, shop);
    expect(progress.build).toMatchObject({ done: 1, total: 5, percent: 20 });
    expect(progress.shop).toMatchObject({ done: 3, total: 4, percent: 75 });
  });

  it("الرقم الكلي بيعدّ الاتنين — مش واحد منهم", () => {
    const progress = workspaceProgress(build, shop);
    expect(progress.overall.done).toBe(4);
    expect(progress.overall.total).toBe(9);
    expect(progress.overall.percent).toBe(44);
  });

  it("قايمة فاضية مش ١٠٠٪", () => {
    expect(workspaceProgress([], []).overall.percent).toBe(0);
  });

  it("الشاشتين بياخدوا أرقامهم من الدالة دي، مش من حساب لوحدهم", () => {
    const onboarding = readFileSync(join(root, "app/onboarding/page.tsx"), "utf8");
    const dashboard = readFileSync(join(root, "app/dashboard/page.tsx"), "utf8");
    expect(onboarding).toContain("workspaceProgress(steps, shopSteps)");
    // No screen works out a percentage of its own any more.
    expect(onboarding).not.toContain("Math.round((done / steps.length) * 100)");
    expect(onboarding).not.toContain("Math.round((shopSteps.filter((step) => step.done).length / shopSteps.length) * 100)");
    // The dashboard's card counts the same shop list the onboarding section counts — no number of its own.
    expect(dashboard).toContain("storeSteps(");
    expect(dashboard).toContain("storeSteps(shop).length");
    // And it no longer promises steps «تحت» that are not there.
    expect(dashboard).not.toContain("الباقي تحت");
  });
});
