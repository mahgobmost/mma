// السيرفر ماينديش دالة من موديول كلاينت.
//
// العطل اللي الملف ده بيمنعه: صفحة المتجر (سيرفر كومبوننت) كانت بتنادي `bestDeal(rows)` من موديول
// مكتوب فيه `"use client"`. أي تصدير غير كومبوننت من موديول كلاينت بيبقى **مرجع** لكومبوننت كلاينت،
// والنداء عليه وقت الرندر بيرمي «Attempted to call … from the server» — فالصفحة كلها بتقع في شاشة
// الخطأ، والسيرفر بيرجّع قشرة فاضية و`digest` بس، فالتشخيص بيضيع.
//
// القاعدة: ملف سيرفر (مالوش `"use client"`) يقدر يستورد من ملف كلاينت **كومبوننتس بس** (اسمها بحرف
// كبير). الدوال والأ Types بتتكتب في موديول عادي.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

const isClientModule = (file: string) => /^\s*["']use client["'];?/m.test(readFileSync(file, "utf8").slice(0, 400));

function resolveImport(fromFile: string, spec: string): string | null {
  if (!spec.startsWith(".")) {
    if (!spec.startsWith("@/")) return null;
    return resolve(ROOT, spec.slice(2));
  }
  return resolve(dirname(fromFile), spec);
}

function fileAt(base: string): string | null {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      /* مش موجود */
    }
  }
  return null;
}

describe("السيرفر ماينديش دالة كلاينت", () => {
  it("كل اسم مستورد من موديول `use client` في ملف سيرفر يبدأ بحرف كبير (كومبوننت)", () => {
    const broken: string[] = [];
    for (const file of [...walk(join(ROOT, "app")), ...walk(join(ROOT, "components")), ...walk(join(ROOT, "lib"))]) {
      const source = readFileSync(file, "utf8");
      if (/^\s*["']use client["'];?/m.test(source.slice(0, 400))) continue;
      // ملفات الاختبار بتشتغل في node وبتستورد الدوال مباشرة — مش رندر سيرفر.
      if (/\.test\.tsx?$/.test(file)) continue;
      for (const match of source.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g)) {
        const names = match[1] ?? "";
        const spec = match[2] ?? "";
        const target = fileAt(resolveImport(file, spec) ?? "");
        if (!target || !isClientModule(target)) continue;
        for (const raw of names.split(",")) {
          const name = (raw.replace(/\btype\b/, "").split(/\s+as\s+/)[0] ?? "").trim();
          if (!name) continue;
          // الأنواع بتتشال وقت الكومبايل، فمابتوصلش للسيرفر — والكومبوننت اسمه بحرف كبير.
          if (/\btype\b/.test(raw)) continue;
          if (!/^[A-Z]/.test(name)) {
            broken.push(`${relative(ROOT, file)}: ${name} من ${relative(ROOT, target)} (موديول كلاينت)`);
          }
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it("`bestDeal` و`dealCountdown` في موديول مش كلاينت، والصفحة بتستوردهم منه", () => {
    const data = readFileSync(join(ROOT, "components/store/deal-of-day-data.ts"), "utf8");
    expect(data).not.toMatch(/^\s*["']use client["']/m);
    expect(data).toContain("export function bestDeal");
    expect(data).toContain("export function dealCountdown");
    const page = readFileSync(join(ROOT, "app/s/[slug]/page.tsx"), "utf8");
    expect(page).toContain('from "../../../components/store/deal-of-day-data"');
    expect(page).not.toMatch(/import\s*\{[^}]*bestDeal[^}]*\}\s*from\s*"[^"]*deal-of-day"/);
  });
});
