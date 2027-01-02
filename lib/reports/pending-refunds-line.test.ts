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
    // قراية واحدة لكل الحالات: المعلّق بيتفلتر في الكود، و`refunded` بيسيب بصمة «عنده صف» على الأوردر.
    expect(lib).toMatch(/select\("order_id,amount,status,landing_orders!inner\(created_at\)"\)/);
    // التصنيف في دالة واحدة (`pendingRefundRows`) التقرير والكارت بيقراوا منها.
    expect(lib).toMatch(/export function pendingRefundRows\(/);
    expect(lib).toMatch(/const pending = pendingRefundRows\(returns\);/);
    expect(lib).toMatch(/landing_orders!inner\(created_at\)/);
    expect(route).toMatch(/loadPendingRefunds\(/);
    expect(route).toMatch(/pendingRefunds/);
  });

  it("قراية فشلت = «مش مقاس» مش صفر", () => {
    const lib = readFileSync(join(root, "lib/reports/sales-refunds.ts"), "utf8");
    expect(lib).toMatch(/if \(read\.error\) return \{ value: null, error: read\.error\.message \};/);
    // `null` من القراية الفاشلة بيفضل `null` — ومعاه مسار الدالة المحدّثة (`0359`).
    expect(route).toMatch(
      /const pendingRefunds = pendingFromDb \? dbTotals\.pendingRefunds \?\? null : pendingRead\?\.value \?\? null;/,
    );
  });

  it("السطر جوّه كارت المردود، وبينطفي عند صفر", () => {
    expect(page).toMatch(/totals\.pendingRefunds && totals\.pendingRefunds\.count > 0/);
    expect(page).toMatch(/data-pending-refunds/);
  });

  it("بيقول صراحة إنه مش متخصوم", () => {
    expect(page).toContain("لسه ماتخصمش من المحصّل — لسه مااتردّش");
  });
});

// ---------------------------------------------------------------------------------------------------
// قرار المالك: **سطر واحد** بيعدّ الاتنين — صفوف المرتجعات المعلّقة، وأوردرات `refund_pending` اللي
// ملهاش صف مرتجع. قبل كده التانية كانت بتغيب عن كل رقم: أوردر ٤١٤ حالته `refund_pending` ومفيش له صف،
// فالتقرير ماكانش شايفه أصلًا.
describe("السطر بيعدّ الحالتين مع بعض", () => {
  type Fixture = Record<string, unknown>;

  /** قارئ مزيف: كل جدول بيرجّع صفوفه، والسلسلة بترجّع نفسها عشان `.eq().gte().lt()`. */
  function reader(fixture: Fixture) {
    const chain = (rows: unknown) => {
      const self: Record<string, unknown> = {
        data: rows,
        error: null,
        eq: () => self,
        neq: () => self,
        gte: () => self,
        lt: () => self,
        in: () => self,
        then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve),
      };
      return self;
    };
    return { from: (table: string) => ({ select: () => chain(fixture[table] ?? []) }) };
  }

  it("مرتجع معلّق + أوردر refund_pending من غير صف = سطر واحد بالاتنين", async () => {
    const { loadPendingRefunds } = await import("./sales-refunds");
    const read = await loadPendingRefunds(
      reader({
        store_returns: [{ order_id: "a", amount: 100, status: "received" }],
        landing_orders: [
          { id: "b", cod_collected: 414, total: 414 },
          { id: "c", cod_collected: 50, total: 50 },
        ],
      }) as never,
      "ws",
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-02-01T00:00:00Z"),
    );
    expect(read.value?.count).toBe(3);
    expect(read.value?.amount).toBe(564);
    expect(read.value?.withoutRow).toBe(2);
    expect(read.value?.unmeasured).toBe(0);
  });

  it("أوردر refund_pending عنده صف مرتجع مايتعدّش مرتين", async () => {
    const { loadPendingRefunds } = await import("./sales-refunds");
    const read = await loadPendingRefunds(
      reader({
        store_returns: [{ order_id: "a", amount: 100, status: "received" }],
        landing_orders: [{ id: "a", cod_collected: 100, total: 100 }],
      }) as never,
      "ws",
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-02-01T00:00:00Z"),
    );
    expect(read.value?.count).toBe(1);
    expect(read.value?.amount).toBe(100);
    expect(read.value?.withoutRow).toBe(0);
  });

  it("مرتجع اترد مايتعدّش معلّق، واللي من غير مبلغ بيتعدّ ومش بيتحسب صفر", async () => {
    const { loadPendingRefunds } = await import("./sales-refunds");
    const read = await loadPendingRefunds(
      reader({
        store_returns: [
          { order_id: "a", amount: 390, status: "refunded" },
          { order_id: "b", amount: null, status: "received" },
        ],
        landing_orders: [],
      }) as never,
      "ws",
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-02-01T00:00:00Z"),
    );
    expect(read.value?.count).toBe(1);
    expect(read.value?.amount).toBe(0);
    expect(read.value?.unmeasured).toBe(1);
  });

  it("الشاشة بتقول «من غير صف مرتجع» بالعدد", () => {
    expect(page).toContain("من غير صف مرتجع");
    expect(page).toMatch(/totals\.pendingRefunds\.withoutRow > 0/);
  });
});
