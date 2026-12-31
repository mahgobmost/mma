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

  it("جدول فاضي: كامل ومفيش خطأ", async () => {
    const all = await readAllRows(async () => ({ data: [], error: null }));
    expect(all.rows).toEqual([]);
    expect(all.complete).toBe(true);
  });
});
