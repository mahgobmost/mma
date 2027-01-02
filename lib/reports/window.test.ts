// حدود الفترة بتوقيت المتجر، مش بتوقيت السيرفر.
import { describe, expect, it } from "vitest";
import { nextDay, reportWindow, zonedMidnight } from "./window";

describe("منتصف ليل المتجر", () => {
  it("١ ديسمبر في القاهرة = ١٠ بالليل UTC يوم ٣٠ نوفمبر (شتاءً، +٢)", () => {
    expect(zonedMidnight("2026-12-01")?.toISOString()).toBe("2026-11-30T22:00:00.000Z");
  });

  it("١ يوليو في القاهرة = ٩ بالليل UTC يوم ٣٠ يونيو (صيفًا، +٣)", () => {
    expect(zonedMidnight("2026-07-01")?.toISOString()).toBe("2026-06-30T21:00:00.000Z");
  });

  it("تاريخ غلط = مش معروف", () => {
    expect(zonedMidnight("01/12/2026")).toBeNull();
  });

  it("اليوم اللي بعد", () => {
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
  });
});

describe("نافذة التقرير", () => {
  it("تبدأ من منتصف ليل أول يوم وتنتهي بمنتصف ليل اليوم اللي بعده", () => {
    const window = reportWindow("2026-12-01", "2026-12-30");
    expect(window.ok).toBe(true);
    if (!window.ok) return;
    expect(window.from.toISOString()).toBe("2026-11-30T22:00:00.000Z");
    // منتصف ليل ٣١ ديسمبر بتوقيت القاهرة = ٣٠ ديسمبر ٢٢:٠٠Z، والنافذة نصف مفتوحة عنده.
    expect(window.until.toISOString()).toBe("2026-12-30T22:00:00.000Z");
  });

  it("العيب القديم: منتصف ليل UTC كان بيزحلق الحدّين ساعتين لقدّام", () => {
    // الكود القديم كان بيبني الحدود بـ`new Date("...T00:00:00")`، يعني منتصف ليل UTC = ٢ الصبح
    // بتوقيت القاهرة. فالحدّين الاتنين كانوا متأخرين ساعتين: بداية متأخرة (أوردرات أول يوم ناقصة) ونهاية
    // متأخرة (أوردرات من اليوم اللي بعد آخر يوم داخلة). نفس الطول، نافذة متزحلقة.
    const window = reportWindow("2026-12-01", "2026-12-30");
    if (!window.ok) throw new Error("window");
    const oldStart = new Date("2026-12-01T00:00:00Z");
    const oldUntil = new Date("2026-12-31T00:00:00Z");
    expect(oldStart.getTime() - window.from.getTime()).toBe(2 * 60 * 60 * 1000);
    expect(oldUntil.getTime() - window.until.getTime()).toBe(2 * 60 * 60 * 1000);
  });

  it("نهاية قبل البداية = خطأ مفهوم", () => {
    const window = reportWindow("2026-12-30", "2026-12-01");
    expect(window.ok).toBe(false);
    if (!window.ok) expect(window.code).toBe("bad_range");
  });

  it("تاريخ ناقص = خطأ مفهوم", () => {
    expect(reportWindow(null, "2026-12-01").ok).toBe(false);
  });
});

// --- أيام تغيير التوقيت الصيفي ---------------------------------------------------------------
//
// مصر بتحوّل آخر جمعة في أبريل (الساعة ٠٠:٠٠ بتبقى ٠١:٠٠، فمنتصف ليل اليوم ده مش موجود) وآخر خميس في
// أكتوبر (الساعة ٢٤:٠٠ بترجع ٢٣:٠٠، فمنتصف ليل اليوم اللي بعده بيحصل مرتين). الاختبارات دي بتقيس الحدّين
// في اليومين دول، مش في يوم عادي بس.

const CAIRO = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  // `hour12: false` مش ثابتة: على ICU جديد بتتحوّل لـh24، فمنتصف الليل بيتكتب «24:00» والاختبار
  // بيفشل على CI وهو سليم على جهاز تاني. `h23` بتدّي «00:00» في كل مكان.
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** اللحظة زي ما القاهرة بتقراها: `2026-04-24 01:00`. */
function inCairo(at: Date): string {
  const parts = Object.fromEntries(CAIRO.formatToParts(at).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

describe("أيام تغيير التوقيت", () => {
  it("بداية التوقيت الصيفي (٢٤ أبريل ٢٠٢٦): منتصف الليل مش موجود، فالحد أول لحظة في اليوم", () => {
    const start = zonedMidnight("2026-04-24");
    expect(start).not.toBeNull();
    // القاهرة بقت +٣ من الساعة ٠١:٠٠، فأول لحظة في اليوم هي ٠١:٠٠ مش ٠٠:٠٠.
    expect(inCairo(start!)).toBe("2026-04-24 01:00");
    // وأول لحظة فعلًا: دقيقة قبل كده اليوم اللي فات.
    expect(inCairo(new Date(start!.getTime() - 60_000))).toBe("2026-04-23 23:59");
  });

  it("نهاية التوقيت الصيفي (٣٠ أكتوبر ٢٠٢٦): منتصف الليل بيحصل مرتين، والحد أول مرة", () => {
    const start = zonedMidnight("2026-10-30");
    expect(start).not.toBeNull();
    expect(inCairo(start!)).toBe("2026-10-30 00:00");
    expect(inCairo(new Date(start!.getTime() - 60_000))).toBe("2026-10-29 23:59");
  });

  it("اليوم اللي قبل التحويل واللي بعده على الحد الصح", () => {
    expect(inCairo(zonedMidnight("2026-04-23")!)).toBe("2026-04-23 00:00");
    expect(inCairo(zonedMidnight("2026-04-25")!)).toBe("2026-04-25 00:00");
    expect(inCairo(zonedMidnight("2026-10-29")!)).toBe("2026-10-29 00:00");
    expect(inCairo(zonedMidnight("2026-10-31")!)).toBe("2026-10-31 00:00");
  });

  it("نافذة بتعدّي على التحويل الصيفي: كل يوم داخلها بيومه، والطول ٢٤ ساعة ± ساعة", () => {
    const window = reportWindow("2026-04-01", "2026-04-30");
    expect(window.ok).toBe(true);
    if (!window.ok) return;
    expect(inCairo(window.from)).toBe("2026-04-01 00:00");
    expect(inCairo(window.until)).toBe("2026-05-01 00:00");
    const hours = (window.until.getTime() - window.from.getTime()) / 3_600_000;
    // ٣٠ يوم، واحد منهم ٢٣ ساعة — فالطول ٧١٩ ساعة مش ٧٢٠.
    expect(hours).toBe(719);
  });

  it("نافذة بتعدّي على نهاية التوقيت الصيفي: ٣١ يوم + ساعة = ٧٤٥ ساعة", () => {
    const window = reportWindow("2026-10-01", "2026-10-31");
    expect(window.ok).toBe(true);
    if (!window.ok) return;
    expect(inCairo(window.from)).toBe("2026-10-01 00:00");
    expect(inCairo(window.until)).toBe("2026-11-01 00:00");
    // أكتوبر ٣١ يوم = ٧٤٤ ساعة، والساعة اللي رجعت مرة تانية بتخليها ٧٤٥.
    expect((window.until.getTime() - window.from.getTime()) / 3_600_000).toBe(745);
  });
});
