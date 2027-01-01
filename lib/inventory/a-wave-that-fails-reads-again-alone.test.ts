// الحارس: الموجة اللي صفحة فيها اتلقت رفض من القاعدة بتعيد الصفحة **لوحدها** قبل ما تعلن الفشل.
//
// العطل: أربع صفحات مع بعض على استعلام تقيل → القاعدة ترفض واحدة → `readAllRows` ترجّع فشل للكل،
// و`/api/reports/inventory` رجّع 400 `variants_read_failed` على مساحة ١٠٠٠ منتج (ونفس الراوت ناجح على
// ٥٠٠). الموجة كانت بتكسّر القراية بدل ما تسرّعها.
import { describe, expect, it } from "vitest";
import { readAllRows } from "./read-all";

describe("readAllRows بموجة", () => {
  it("re-reads a page that failed inside the wave, alone, instead of failing the whole read", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const readPage = async (from: number, to: number) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      const concurrent = inFlight > 1;
      inFlight -= 1;
      // المعاملة المتزامنة بترفض؛ اللي بيقرا لوحده بينجح.
      if (concurrent && from >= 1000) return { data: null, error: { message: "too many connections" } };
      const size = Math.min(to, 2499) - from + 1;
      return { data: Array.from({ length: Math.max(0, size) }, (_, i) => from + i), error: null };
    };
    const result = await readAllRows<number>(readPage, 1000, 5, 4);
    expect(result.error).toBeNull();
    expect(result.rows.length).toBe(2500);
  });

  it("still fails when the page fails alone too", async () => {
    const result = await readAllRows<number>(async () => ({ data: null, error: { message: "boom" } }), 1000, 5, 4);
    expect(result.error).toBe("boom");
    expect(result.complete).toBe(false);
  });
});
