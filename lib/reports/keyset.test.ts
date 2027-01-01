// keyset بدل offset: الاختبارات دي بتتحقق من الحاجة الوحيدة اللي بتفرق — إن الصفحة الجاية
// بتطلب «بعد آخر صف قريته» مش «اعدّي ٩٠٠٠ صف».
import { describe, expect, it } from "vitest";
import { keysetFilter, readAllKeyset, type KeysetCursor } from "./keyset";

const row = (n: number, createdAt = "2026-01-01T00:00:00+00:00") => ({ id: `o${String(n).padStart(4, "0")}`, created_at: createdAt });

/** جدول فيك، بيطبّق شرط الـcursor زي ما القاعدة بتعمله. */
function fakeTable(rows: Array<{ id: string; created_at: string }>) {
  const asked: Array<KeysetCursor | null> = [];
  const fetchPage = async (after: KeysetCursor | null, limit: number) => {
    asked.push(after);
    const start = after ? rows.findIndex((r) => r.id === after.id) + 1 : 0;
    return { data: rows.slice(start, start + limit), error: null };
  };
  return { fetchPage, asked };
}

describe("keyset بدل offset", () => {
  it("بيقرا الجدول كله من غير ما يطلب offset", async () => {
    const rows = Array.from({ length: 2500 }, (_, i) => row(i));
    const { fetchPage, asked } = fakeTable(rows);
    const all = await readAllKeyset(fetchPage, { pageSize: 1000 });
    expect(all.rows).toHaveLength(2500);
    expect(all.complete).toBe(true);
    // ٣ رحلات: ١٠٠٠ + ١٠٠٠ + ٥٠٠. مش ٣ رحلات بـoffset.
    expect(all.pages).toBe(3);
    // أول رحلة من غير cursor، والتانية والثالثة بتبدأ من آخر صف اتقرا.
    expect(asked[0]).toBeNull();
    expect(asked[1]).toEqual({ createdAt: rows[999]!.created_at, id: rows[999]!.id });
    expect(asked[2]).toEqual({ createdAt: rows[1999]!.created_at, id: rows[1999]!.id });
  });

  it("الشرط بيقطع التعادل بالـid: أوردرين في نفس الثانية مايتكرروش ولا يتشالوا", async () => {
    const same = "2026-01-01T00:00:00+00:00";
    const rows = [row(1, same), row(2, same), row(3, same)];
    const { fetchPage } = fakeTable(rows);
    const all = await readAllKeyset(fetchPage, { pageSize: 1 });
    expect(all.rows.map((r) => r.id)).toEqual(["o0001", "o0002", "o0003"]);
    expect(all.complete).toBe(true);
  });

  it("شرط الـcursor بيقول gt مش gte — وإلا الصف الأخير بيتكرر", () => {
    const filter = keysetFilter({ createdAt: "2026-01-01T00:00:00+00:00", id: "abc" });
    expect(filter).toContain("created_at.gt.");
    expect(filter).toContain("created_at.eq.");
    expect(filter).toContain("id.gt.abc");
    expect(keysetFilter(null)).toBeNull();
  });

  it("صفحة فشلت: الخطأ بيرجع، والقايمة مش كاملة", async () => {
    let call = 0;
    const all = await readAllKeyset(async () => {
      call += 1;
      return call === 1 ? { data: [row(1)], error: null } : { data: null, error: { message: "timeout" } };
    }, { pageSize: 1 });
    expect(all.error).toBe("timeout");
    expect(all.complete).toBe(false);
    expect(all.rows).toHaveLength(1);
  });

  it("سقف الصفحات: بيقول إن القايمة بادئة مش الجدول", async () => {
    const rows = Array.from({ length: 10 }, (_, i) => row(i));
    const { fetchPage } = fakeTable(rows);
    const all = await readAllKeyset(fetchPage, { pageSize: 2, maxPages: 3 });
    expect(all.rows).toHaveLength(6);
    expect(all.complete).toBe(false);
  });

  it("جدول فاضي: كامل من أول رحلة", async () => {
    const all = await readAllKeyset(async () => ({ data: [], error: null }));
    expect(all.rows).toEqual([]);
    expect(all.complete).toBe(true);
    expect(all.pages).toBe(1);
  });
});
