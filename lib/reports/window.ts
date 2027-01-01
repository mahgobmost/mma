// نافذة التقرير: «من يوم كذا ليوم كذا» بتوقيت **المتجر**، لا بتوقيت السيرفر.
//
// العيب اللي الملف ده موجود عشانه: الراوت كان بيبني حدود الفترة بـ`new Date("2026-12-01T00:00:00")`،
// ودي بتتقرا بتوقيت العملية اللي بتشغّل الكود. على Cloudflare Workers الوقت UTC، فالتقرير كان بيبدأ
// منتصف ليل UTC — يعني **٢ الصبح بتوقيت القاهرة** — وينتهي ١٢ بالليل UTC، يعني ٢ الصبح كمان. النتيجة:
// أول ساعتين من أول يوم وآخر ساعتين من آخر يوم مش في التقرير، والفرق بيطلع أوردرات وفلوس ناقصة من
// غير ما حد يعرف ليه. نفس العيب في أي تقرير بياخد تاريخ من الشاشة.
//
// الحساب هنا بيدي حدود الفترة **كلحظات UTC** اللي بتتقابل مع منتصف ليل المتجر: الشاشة بتقول
// «١ ديسمبر» والتقرير بيسأل عن `2026-11-30T22:00:00Z` (٢ بالليل بتوقيت القاهرة، شتاءً).

/** توقيت المتجر الافتراضي — نفس اللي بيستخدمه باقي النظام (`jobs`, `parity`, التصدير). */
export const SHOP_TIMEZONE = "Africa/Cairo";

/** فرق المنطقة عن UTC بالدقايق في اللحظة دي (٢ في الشتاء، ٣ في الصيف). */
function offsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  const asUTC = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return (asUTC - at.getTime()) / 60000;
}

/**
 * منتصف ليل اليوم `YYYY-MM-DD` بتوقيت `timeZone`، كلحظة UTC.
 *
 * مرتين: الفرق بيتحسب عند تخمين أول (منتصف ليل UTC)، وبعدين بيتحسب تاني عند اللحظة الناتجة — عشان
 * يوم تغيير التوقيت الصيفي ما يزحلقش ساعة.
 */
export function zonedMidnight(day: string, timeZone: string = SHOP_TIMEZONE): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const naive = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(naive.getTime())) return null;
  let at = new Date(naive.getTime() - offsetMinutes(naive, timeZone) * 60000);
  at = new Date(naive.getTime() - offsetMinutes(at, timeZone) * 60000);
  return at;
}

/** اليوم اللي بعد `YYYY-MM-DD` — حدود الفترة نصف مفتوحة: `[from, until)`. */
export function nextDay(day: string): string {
  const at = new Date(`${day}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + 1);
  return at.toISOString().slice(0, 10);
}

export type ReportWindow = { ok: true; from: Date; until: Date; fromDay: string; toDay: string } | { ok: false; code: string; message: string };

/**
 * النافذة من تاريخين على الشاشة.
 *
 * النهاية **نصف مفتوحة**: آخر يوم اللي اختاره التاجر داخل، واليوم اللي بعده بره — لأن `<= آخر يوم`
 * بيسيب أوردرات آخر لحظة من اليوم بره الحساب.
 */
export function reportWindow(from: string | null, to: string | null, timeZone: string = SHOP_TIMEZONE): ReportWindow {
  if (!from || !to) return { ok: false, code: "missing_range", message: "التقرير محتاج تاريخ بداية وتاريخ نهاية." };
  const start = zonedMidnight(from, timeZone);
  const endDay = zonedMidnight(to, timeZone);
  if (!start || !endDay) return { ok: false, code: "bad_range", message: "التاريخ لازم يكون بالشكل 2026-12-01." };
  const until = zonedMidnight(nextDay(to), timeZone);
  if (!until) return { ok: false, code: "bad_range", message: "تاريخ النهاية مش مقروء." };
  if (until.getTime() <= start.getTime()) return { ok: false, code: "bad_range", message: "تاريخ النهاية قبل تاريخ البداية." };
  return { ok: true, from: start, until, fromDay: from, toDay: to };
}
