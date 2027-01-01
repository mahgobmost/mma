// «مستني رد مبلغ»: المرتجع اللي وصل ولسه الفلوس مااردّتش.
//
// العطل اللي بيحرسه: مرتجع عالق في «وصل المخزن» كان **مش ظاهر في أي رقم** على `/reports/sales` —
// «مردود 0» و«ملغية ومرتجعة 0»، والمستخدم يشوف مرتجع على الشاشة ومش شايفه في الفلوس.
//
// القاعدة اللي السطر بيلتزم بها: الرقم ده **مش خصم**. لسه مااتردّش، فمابيتخصمش من المحصّل — والجملة
// اللي تحته بتقول كده بالنص عشان محدش يقراه غلط.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/reports/sales/route.ts"), "utf8");
const page = readFileSync(join(root, "app/reports/sales/page.tsx"), "utf8");

describe("سطر «مستني رد مبلغ»", () => {
  it("الراوت بيقرا المرتجعات اللي لسه مااتردّتش على نافذة الأوردر", () => {
    // القراية في `lib/reports/sales-refunds.ts` (مكان واحد للمردود)، والراوت بيناديها.
    const lib = readFileSync(join(root, "lib/reports/sales-refunds.ts"), "utf8");
    expect(lib).toMatch(/\.neq\("status", "refunded"\)/);
    expect(lib).toMatch(/landing_orders!inner\(created_at\)/);
    expect(route).toMatch(/loadPendingRefunds\(/);
    expect(route).toMatch(/pendingRefunds/);
  });

  it("قراية فشلت = «مش مقاس» مش صفر", () => {
    const lib = readFileSync(join(root, "lib/reports/sales-refunds.ts"), "utf8");
    expect(lib).toMatch(/if \(read\.error\) return \{ value: null, error: read\.error\.message \};/);
    expect(route).toMatch(/const pendingRefunds = pendingRead\.value;/);
  });

  it("السطر جوّه كارت المردود، وبينطفي عند صفر", () => {
    expect(page).toMatch(/totals\.pendingRefunds && totals\.pendingRefunds\.count > 0/);
    expect(page).toMatch(/data-pending-refunds/);
  });

  it("بيقول صراحة إنه مش متخصوم", () => {
    expect(page).toContain("لسه ماتخصمش من المحصّل — لسه مااتردّش");
  });
});
