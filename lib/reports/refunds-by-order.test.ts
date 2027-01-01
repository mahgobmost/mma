// المردود بيخص **أوردر**، مش تاريخ.
//
// العطل اللي اتقاس: `/bi` كان بيقول «مردود 0» و`/reports/sales` بيعدّ 414 من 414 راجعة كإيراد، لأن
// الفلترة كانت على `refunded_at`. الصف اللي `refunded_at` بتاعه فاضي (اللي سجّله ما كتبش الوقت) أو
// متسجل بعد نهاية الفترة كان بيتشال من الحساب، فالشاشة تقول صفر والفلوس راجعة.
//
// الاختبار ده بيمنع الفلتر يرجع: أي ملف بيفلتر `store_returns` بوقت المرتجع نفسه لازم يبقى في القايمة
// المعلنة تحت، وأي ملف جديد بيعمل كده بيفشل — مش هيعدّي بالسكوت.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

// الملفات اللي لسه بتفلتر بـ`refunded_at` (شاشات بره البند ده). القايمة دي بتنقص، مش بتزيد.
const KNOWN_REMAINING = new Set<string>([]);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (["node_modules", ".next", ".open-next", ".git"].includes(entry.name)) continue;
      walk(path, out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
      out.push(path);
    }
  }
  return out;
}

/** الأسطر اللي بتعمل فلتر على وقت المرتجع، مش على الأوردر اللي المرتجع بيخصه. */
function refundDateFilters(source: string): number[] {
  const lines = source.split("\n");
  const found: number[] = [];
  lines.forEach((line, index) => {
    if (!/refunded_at/.test(line)) return;
    // التعليق مش فلتر: بنقرا الكود بس.
    const code = line.replace(/\/\/.*$/, "");
    if (!/refunded_at/.test(code)) return;
    // قراية العمود في `select` أو في نوع صف مش فلتر.
    if (/\.select\(|type |:\s*string \| null|\bstatus\b.*refunded_at/.test(code) && !/\.(gte|lt|lte|gt)\(/.test(code)) return;
    found.push(index + 1);
  });
  return found;
}

describe("المرتجع بيتحسب على أوردره مش على تاريخه", () => {
  const offenders = walk("app")
    .map((path) => ({ path, lines: refundDateFilters(readFileSync(join(root, path), "utf8")) }))
    .filter((file) => file.lines.length > 0);

  it("مفيش شاشة جديدة بتفلتر مردود بـrefunded_at", () => {
    const unexpected = offenders.filter((file) => !KNOWN_REMAINING.has(file.path));
    expect(unexpected.map((file) => `${file.path}:${file.lines.join(",")}`)).toEqual([]);
  });

  it("الشاشات اللي اتصلحت مبقتش في القايمة", () => {
    const still = offenders.map((file) => file.path);
    for (const fixed of [
      "app/api/reports/sales/route.ts",
      "app/api/reports/profit/route.ts",
      "app/bi/page.tsx",
      "app/dashboard/page.tsx",
      "app/cod/page.tsx",
    ]) {
      expect(still).not.toContain(fixed);
    }
  });

  it("الكاشف نفسه شغال: عيّنة فيها الفلتر القديم بتتكشف", () => {
    // لو الكاشف بقى ما بيلقطش حاجة، الاختبار اللي فوق بيعدّي وهو مش بيفحص. العيّنة دي بتتأكد إنه شغال.
    const sample = [
      "const r = await sb.from(\"store_returns\").select(\"amount\")",
      "  .gte(\"refunded_at\", since);",
      "// refunded_at في تعليق مش فلتر",
      '.select("id,order_id,amount,refunded_at")',
    ].join("\n");
    expect(refundDateFilters(sample)).toEqual([2]);
  });

  it("sales و/bi بيقروا المردود على الأوردر", () => {
    // قراية المردودات اتجمّعت في `lib/reports/sales-refunds.ts` (التقرير والملف بقوا بيقروا من مكان
    // واحد)، فالحارس بيسأل الملف ده — والراوت لازم يفضل بينادي عليه، مش يعمل خريطة تانية بنفسه.
    const sales = readFileSync(join(root, "lib/reports/sales-refunds.ts"), "utf8");
    expect(sales).toMatch(/landing_orders!inner\(created_at\)/);
    expect(sales).toMatch(/\.gte\("landing_orders\.created_at"/);
    const route = readFileSync(join(root, "app/api/reports/sales/route.ts"), "utf8");
    expect(route).toContain("loadSalesRefunds(");
    const bi = readFileSync(join(root, "app/bi/page.tsx"), "utf8");
    expect(bi).toMatch(/landing_orders!inner\(created_at\)/);
    expect(bi).toMatch(/\.gte\("landing_orders\.created_at", since\)/);
  });
});
