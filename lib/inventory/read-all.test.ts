import { describe, expect, it } from "vitest";
import { readAllRows } from "./read-all";

const range = (count: number, offset = 0) => Array.from({ length: count }, (_, i) => ({ id: `v${offset + i}` }));

describe("قراءة الجدول كله", () => {
  it("بيقرا كل الصفحات مش أول واحدة", async () => {
    const pages = [range(1000, 0), range(1000, 1000), range(250, 2000)];
    let asked = 0;
    const all = await readAllRows(async (from, to) => {
      const page = pages[asked];
      asked += 1;
      expect(to - from + 1).toBe(1000);
      return { data: page ?? [], error: null };
    });
    expect(all.rows).toHaveLength(2250);
    expect(all.complete).toBe(true);
    expect(all.error).toBeNull();
    expect(asked).toBe(3);
  });

  it("الـ٥٠٠ اللي كانوا بيسكتوا بقوا ٢٠٠٠", async () => {
    // نفس الشكل اللي كان على الشاشة: `limit(500)` بيسيب ١٥٠٠ خيار برّا، والمنتج يبان من غير خيارات.
    const table = range(2000);
    const capped = table.slice(0, 500);
    expect(capped).toHaveLength(500);
    const all = await readAllRows(async (from, to) => ({ data: table.slice(from, to + 1), error: null }));
    expect(all.rows).toHaveLength(2000);
    expect(all.rows.length).toBeGreaterThan(capped.length);
  });

  it("صفحة فشلت بتقول إنها فشلت، ومبتعدّيش القايمة كنها كاملة", async () => {
    const all = await readAllRows(async (from) => {
      if (from === 0) return { data: range(1000), error: null };
      return { data: null, error: { message: "connection reset" } };
    });
    expect(all.error).toBe("connection reset");
    expect(all.complete).toBe(false);
    expect(all.rows).toHaveLength(1000);
  });

  it("سقف الصفحات بيمنع حلقة مالهاش آخر، وبيقول إن القايمة ناقصة", async () => {
    const all = await readAllRows(async () => ({ data: range(10), error: null }), 10, 3);
    expect(all.rows).toHaveLength(30);
    expect(all.complete).toBe(false);
  });

  it("بالموجة: نفس الصفوف، ووقت أقل — الصفحات بتتبعت مع بعض", async () => {
    const table = range(10000);
    let inFlight = 0;
    let peak = 0;
    const readPage = async (from: number, to: number) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight -= 1;
      return { data: table.slice(from, to + 1), error: null };
    };
    const sequential = await readAllRows(readPage, 1000, 20);
    peak = 0;
    const waved = await readAllRows(readPage, 1000, 20, 4);
    expect(waved.rows).toEqual(sequential.rows);
    expect(waved.complete).toBe(true);
    expect(peak).toBe(4);
    // القياس نفسه بيتقاس: عدد الموجات وأقصى صفحات في الهوا — مش بنفترض إن الموجة شغالة.
    expect(waved.waves).toBeLessThan(sequential.waves);
    expect(waved.maxInFlight).toBe(4);
    expect(typeof waved.ms).toBe("number");
  });

  it("موجة فيها صفحة ناقصة: بتوقف عندها ومبتاخدش اللي بعدها", async () => {
    // الصفحة ١ قصيرة = الجدول خلص. الصفحة ٢ اتقرت في نفس الموجة وردّت فاضي — مش بتضيف حاجة.
    const pages = [range(1000, 0), range(300, 1000), [], []];
    const asked: number[] = [];
    const all = await readAllRows(
      async (from) => {
        const index = from / 1000;
        asked.push(index);
        return { data: pages[index] ?? [], error: null };
      },
      1000,
      20,
      4,
    );
    expect(all.rows).toHaveLength(1300);
    expect(all.complete).toBe(true);
    expect(asked).toEqual([0, 1, 2, 3]);
  });

  it("موجة فيها صفحة فشلت: الخطأ بيوصل، والقايمة مش كاملة", async () => {
    const all = await readAllRows(
      async (from) => (from === 2000 ? { data: null, error: { message: "timeout" } } : { data: range(1000, from), error: null }),
      1000,
      20,
      4,
    );
    expect(all.error).toBe("timeout");
    expect(all.complete).toBe(false);
  });

  it("جدول فاضي: كامل ومفيش خطأ", async () => {
    const all = await readAllRows(async () => ({ data: [], error: null }));
    expect(all.rows).toEqual([]);
    expect(all.complete).toBe(true);
  });

  it("بيقول القياس: عدد الموجات وأقصى صفحات في الهوا والزمن", async () => {
    const table = Array.from({ length: 2500 }, (_, i) => ({ id: `v${i}` }));
    const all = await readAllRows(async (from, to) => ({ data: table.slice(from, to + 1), error: null }), 1000, 20, 4);
    expect(all.complete).toBe(true);
    // ٣ صفحات كاملة + صفحة ناقصة = ٤ طلبات، والموجة بعتتهم مع بعض.
    expect(all.waves).toBe(1);
    expect(all.maxInFlight).toBe(4);
    expect(typeof all.ms).toBe("number");
    const sequential = await readAllRows(async (from, to) => ({ data: table.slice(from, to + 1), error: null }), 1000, 20, 1);
    // بالتسلسل: ١٠٠٠ + ١٠٠٠ + ٥٠٠ = ٣ رحلات، صفحة واحدة في الهوا كل مرة.
    expect(sequential.waves).toBe(3);
    expect(sequential.maxInFlight).toBe(1);
  });
});
