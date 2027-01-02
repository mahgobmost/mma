// سطر الفترة في الداشبورد: بيتولّد من الفترة المختارة، وبيقول لو القراية وقفت عند سقفها.
//
// العطل المقيس (دورة ٨): السطر كان ثابت «من أول الشهر لحد دلوقتي» مهما بدّلت الفترة (٧ / ٣٠ / ٩٠ يوم) —
// الفلترة شغالة والوصف بيكدب. والقراية بتقف عند `ORDERS_MAX` صف، فسطر بيقول «كله» فوق ١٠٠٠ أوردر
// بيكدب على رقم.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/dashboard/page.tsx"), "utf8");

describe("سطر أوردرات الفترة", () => {
  it("بيوصف الفترة المختارة، مش نص ثابت", () => {
    expect(source).not.toContain("من أول الشهر لحد دلوقتي");
    expect(source).toContain("`آخر ${days} يوم`");
  });

  it("بيقول الفرق لما القراية تقف عند السقف", () => {
    // عدّ القاعدة (`count: exact`) هو اللي بيقول على قد إيه، والفرق بيتطبع بدل ما يتسكت عليه.
    expect(source).toContain("dbOrders > stats.count");
    expect(source).toContain("${stats.count} من أصل ${dbOrders}");
  });

  it("والسقف نفسه لسه مكتوب ومحدود، والعدّ الحقيقي موجود", () => {
    expect(source).toMatch(/const ORDERS_MAX = \d+;/);
    expect(source).toContain('{ count: "exact", head: true }');
  });
});
