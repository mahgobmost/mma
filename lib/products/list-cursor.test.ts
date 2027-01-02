// `GET /api/products/list` — الصفحة اللي كانت بتتقرا بـ`offset`.
//
// العطل: `range(offset, offset + limit - 1)` بيعدّي الصفوف اللي قبله في كل طلب، فمنتج بيتزوّد أو
// بيتشال وسط الترقيم بيخلّي صفحة تكرّر منتج وصفحة تعدّي منتج — والقايمة دي هي اللي بيتقاس عليها
// «الاستيراد دخل كام» (شوف أول الملف في الراوت). كمان العدّ الكلي (`count: "exact"`) كان بيتحسب في
// كل طلب حتى لو محدش هيبص على الرقم.
//
// المفتاح (`created_at`, `id`) والمسار الجديد مقفولين بـ`CURSOR_PAGINATION=on`: قاعدة الفرع إن مفيش
// تغيير في رد API من غير إعداد صريح. من غير المفتاح، الرد هو نفسه بالحرف.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/products/list/route.ts"), "utf8");

describe("قايمة المنتجات: الترقيم", () => {
  it("المسار بالمفتاح مقفول بـCURSOR_PAGINATION، والافتراضي هو الرد القديم", () => {
    expect(route).toContain('const CURSOR_PAGINATION = process.env.CURSOR_PAGINATION === "on";');
    expect(route).toContain("if (CURSOR_PAGINATION && (cursor || !offset))");
    // مسار الـoffset لسه موجود زي ما هو (تغيير الرد من غير الإعداد ممنوع).
    expect(route).toContain(".range(offset, offset + limit - 1)");
    expect(route).toContain('select(COLUMNS, { count: "exact" })');
    expect(route).toContain("total: Number(rows.count ?? items.length)");
  });

  it("المفتاح (created_at, id) والترتيب اللي بيفترضه", () => {
    expect(route).toContain('column: "created_at"');
    expect(route).toContain('direction: "desc"');
    expect(route).toContain('.order("created_at", { ascending: false })');
    expect(route).toContain('.order("id", { ascending: false })');
    expect(route).toContain("if (after) page = page.or(after);");
  });

  it("hasMore بدل العدّ، والعدّ مايتحسبش إلا لما الطالب يطلبه", () => {
    expect(route).toContain("hasMore: read.hasMore");
    expect(route).toContain("nextCursor: encodeCursor(read.nextCursor)");
    expect(route).toContain('const wantsCount = url.searchParams.get("count") === "exact";');
    expect(route).toContain("total = exact.error ? null : Number(exact.count ?? 0);");
    // العدّ في المسار الجديد بيتطلب بـ`head: true` — مش بيجيب صفوف عشان يعدّها.
    expect(route).toContain('select("id", { count: "exact", head: true })');
  });

  it("القايمة مقيّدة بالمساحة في المسارين", () => {
    expect(route.match(/\.eq\("workspace_id", workspaceId\)/g)?.length).toBeGreaterThanOrEqual(3);
    expect(route).toContain("callerOf(request)");
  });
});
