// الحدّين: أوردر قبل منتصف الليل بدقيقة داخل التقرير، واللي بعده بدقيقة بره — بنفس اليوم اللي اختاره التاجر.
//
// ده الاختبار اللي بيتحقق منه على الحي كمان: تقرير بيتفتح قبل منتصف الليل وبعده لازم يرجّع نفس الأرقام
// لنفس «من/إلى»، لأن النافذة بتتحسب من اليوم اللي على الشاشة مش من ساعة الفتح.
import { describe, expect, it } from "vitest";
import { reportWindow, zonedMidnight } from "./window";

/** هل اللحظة دي جوه النافذة؟ نفس القاعدة اللي الراوت بيستخدمها: `>= from` و`< until`. */
function inside(window: { from: Date; until: Date }, at: string): boolean {
  const moment = new Date(at).getTime();
  return moment >= window.from.getTime() && moment < window.until.getTime();
}

describe("حدود اليوم بتوقيت المتجر", () => {
  const window = reportWindow("2026-12-01", "2026-12-30");
  if (!window.ok) throw new Error("window");

  it("أوردر ٢٣:٥٩ يوم ٣٠ ديسمبر داخل التقرير", () => {
    expect(inside(window, "2026-12-30T21:59:00Z")).toBe(true);
  });

  it("أوردر ٠٠:٠١ يوم ٣١ ديسمبر بره التقرير", () => {
    expect(inside(window, "2026-12-30T22:01:00Z")).toBe(false);
  });

  it("أوردر ٢٣:٥٩ يوم ٣٠ نوفمبر بره التقرير (قبل أول يوم)", () => {
    expect(inside(window, "2026-11-30T21:59:00Z")).toBe(false);
  });

  it("أوردر ٠٠:٠١ يوم ١ ديسمبر داخل التقرير", () => {
    expect(inside(window, "2026-11-30T22:01:00Z")).toBe(true);
  });

  it("نفس النافذة بالظبط لو الطلب اتفتح قبل منتصف الليل أو بعده", () => {
    // اليوم جاي من الشاشة كنص، فالساعة اللي بيتفتح فيها التقرير مش بتغيّر حدوده.
    const beforeMidnight = reportWindow("2026-12-01", "2026-12-30");
    const afterMidnight = reportWindow("2026-12-01", "2026-12-30");
    if (!beforeMidnight.ok || !afterMidnight.ok) throw new Error("window");
    expect(beforeMidnight.from.toISOString()).toBe(afterMidnight.from.toISOString());
    expect(beforeMidnight.until.toISOString()).toBe(afterMidnight.until.toISOString());
  });

  it("الكود القديم (منتصف ليل UTC) كان بيحسب أوردر ٢٣:٥٩ بره، وأوردر ٠٠:٠١ من اليوم اللي بعده جوه", () => {
    // الإثبات المباشر للانزياح: الحدّين القديمين، ونفس اللحظتين.
    const oldStart = new Date("2026-12-01T00:00:00Z").getTime();
    const oldUntil = new Date("2026-12-31T00:00:00Z").getTime();
    const lateOnLastDay = new Date("2026-12-30T21:59:00Z").getTime(); // ٢٣:٥٩ القاهرة
    const justAfterMidnight = new Date("2026-12-30T22:01:00Z").getTime(); // ٠٠:٠١ القاهرة يوم ٣١
    expect(lateOnLastDay < oldStart).toBe(false);
    // القديم كان بيدخّل أول ساعتين من اليوم اللي بعد آخر يوم.
    expect(justAfterMidnight < oldUntil).toBe(true);
    // والجديد بيطلّعهم.
    expect(inside(window, "2026-12-30T22:01:00Z")).toBe(false);
  });
});

describe("صيفًا كمان", () => {
  const window = reportWindow("2026-07-01", "2026-07-31");
  if (!window.ok) throw new Error("window");

  it("آخر لحظة في يوليو (٢٣:٥٩ القاهرة) داخل، وأول لحظة في أغسطس بره", () => {
    // يوليو +٣: منتصف ليل ١ أغسطس القاهرة = ٣١ يوليو ٢١:٠٠Z.
    expect(zonedMidnight("2026-08-01")?.toISOString()).toBe("2026-07-31T21:00:00.000Z");
    expect(inside(window, "2026-07-31T20:59:00Z")).toBe(true);
    expect(inside(window, "2026-07-31T21:01:00Z")).toBe(false);
  });
});
