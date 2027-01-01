// الملف = كل الصفوف. الاختبار بيمشي على أكتر من السقف القديم (٢٠ ألف) ويتأكد إن كل صف وصل، وإن الملف
// اللي بيقف في النص بيقول إنه وقف — مش بيسكت.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TRUNCATED_NOTE, csvStream } from "./csv-export";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

async function drain(stream: ReadableStream<Uint8Array>): Promise<string[]> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  return text.replace(/^\uFEFF/, "").split("\n").filter((line) => line.length > 0);
}

/** A source of `total` rows, handed out in pages of `pageSize`, the way the database answers. */
function source(total: number, pageSize: number, failAtPage?: number) {
  const asked: number[] = [];
  const fetchPage = async (page: number) => {
    asked.push(page);
    if (failAtPage !== undefined && page === failAtPage) return { rows: [] as number[], error: "boom" };
    const from = page * pageSize;
    const rows = Array.from({ length: Math.max(0, Math.min(pageSize, total - from)) }, (_, index) => from + index);
    return { rows, error: null };
  };
  return { fetchPage, asked };
}

const build = (total: number, pageSize: number, failAtPage?: number) => {
  const { fetchPage, asked } = source(total, pageSize, failAtPage);
  const stream = csvStream<number>({
    header: ["الصف"],
    pageSize,
    fetchPage,
    toCells: (row) => [row],
    cell: (value) => String(value ?? ""),
  });
  return { stream, asked };
};

describe("كل الصفوف، مش السقف", () => {
  it("٢٥ ألف صف: الملف فيه ٢٥ ألف صف — مش ٢٠ ألف", async () => {
    const { stream } = build(25000, 1000);
    const lines = await drain(stream);
    expect(lines[0]).toBe("الصف");
    expect(lines).toHaveLength(25001);
    expect(lines[25000]).toBe("24999");
  });

  it("بيكمّل لحد ما المصدر يفضى — والصفحة القصيرة مش علامة نهاية", async () => {
    const { stream, asked } = build(2500, 1000);
    const lines = await drain(stream);
    expect(lines).toHaveLength(2501);
    // 1000 + 1000 + 500 + صفحة فاضية: القفلة على الفاضي مش على القصير، لأن PostgREST بيرجّع 1000 صف
    // كحد أقصى مهما طلبت — و«قصيرة = آخر صفحة» كانت بتقفل الملف عند 1000 من 100,000.
    expect(asked).toEqual([0, 1, 2, 3]);
  });

  it("مصدر فاضي: هيدر بس", async () => {
    const { stream } = build(0, 1000);
    expect(await drain(stream)).toEqual(["الصف"]);
  });
});

describe("ملف بيقف في النص بيقول إنه وقف", () => {
  it("قراية فشلت: الصفوف اللي وصلت + سطر علامة ظاهر", async () => {
    const { stream } = build(25000, 1000, 2);
    const lines = await drain(stream);
    expect(lines[0]).toBe("الصف");
    expect(lines).toHaveLength(1 + 2000 + 1);
    expect(lines[lines.length - 1]).toBe(TRUNCATED_NOTE.join(","));
    expect(lines[lines.length - 1]).toContain("مقطوع");
  });
});

describe("المسارات بقت على القاعدة", () => {
  it("تقرير المبيعات بيبعت الملف وهو بيتولّد، ومفيش بناء من مصفوفة مقصوصة", () => {
    const route = read("app/api/reports/sales/route.ts");
    expect(route).toContain("csvStream<Row>");
    expect(route).not.toContain("const lines = [header.join(\",\")]");
    // The streaming branch is decided before the screen's own orders read, so the file never inherits
    // its ceiling. القراية بقت keyset (p43)، فالمكان اللي بيتقاس هو `readAllKeyset` مش المصفوفة القديمة.
    expect(route.indexOf('format") === "csv"')).toBeLessThan(route.indexOf("readAllKeyset<Row>("));
  });

  it("تقرير المخزون بيرفض بدل ما يصدّر كتالوج ناقص", () => {
    const route = read("app/api/reports/inventory/route.ts");
    expect(route).toContain("productsCapped");
    expect(route).toContain("report_too_large");
    expect(route).toContain("413");
  });
});
