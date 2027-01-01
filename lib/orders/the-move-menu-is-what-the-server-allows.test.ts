// الديالوج كان بيعرض كل الحالات، والدوس على واحدة مش مسموحة بيرجع 409 — والديالوج بيتقفل ومفيش حاجة
// بتظهر. التاجر بيتعلم إن الدوس مش بيجيب نتيجة. الإصلاح من ناحيتين: القايمة من نفس قاعدة السيرفر،
// وأي رفض بيظهر بنصه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { nextStatuses } from "../cod/lifecycle";

const page = readFileSync(join(process.cwd(), "app/orders/page.tsx"), "utf8");
const route = readFileSync(join(process.cwd(), "app/api/orders/status/route.ts"), "utf8");

describe("قايمة النقل = اللي السيرفر بيقبله", () => {
  it("السيرفر بيقيس بـtransitionProblem، والواجهة بتقرا نفس القاعدة", () => {
    expect(route).toContain("transitionProblem(current.status, requested)");
    expect(page).toContain("nextStatuses");
    expect(page).toContain("function movesFrom");
    // الرجوع لورا ممنوع: «اتسلّم» مابيرجعش «اتشحن».
    expect(nextStatuses("delivered")).not.toContain("shipped");
    expect(nextStatuses("shipped").length).toBeGreaterThan(0);
  });

  it("والديالوج بيعرض المسموح بس، وبقول لو مفيش", () => {
    expect(page).toContain("allowedMoves.map");
    expect(page).toContain("مفيش انتقال مسموح من الحالة اللي الأوردر واقف فيها");
    // القايمة الكاملة مابقتش هي اللي بتترسم في ديالوج الحالة.
    expect(page).not.toMatch(/id="orders-bulk-status"[\s\S]{0,400}MOVE_TARGETS\.map/);
  });

  it("وأي رفض بيطلع بنصه، مش بيتبلع", () => {
    expect(page).toContain("else refused.push(sentence(json.code, json.message)");
    // والرسالة بتتعلن في نفس المكان (`role="alert"`)، مش بتترسم وبس.
    expect(page).toContain('role="alert" aria-live="assertive"');
  });

  it("والصرف مع العدّ: أوردر واحد «هيختفي»", () => {
    expect(page).toContain('picked.size === 1 ? "هيختفي" : "هيختفوا"');
    expect(page).toContain('picked.size === 1 ? "وتاريخه" : "وتاريخهم"');
  });
});
