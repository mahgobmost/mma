// سياسة اسمها «امنع» وشرطها «اسمح».
//
// العطل المقيس: `0058` كتبت `create policy … for all to anon using (bucket_id <> 'exports')` — سياسة
// **permissive**، فمعناها في RLS منح anon كل العمليات على كل bucket ما عدا `exports`، يعني فتحت
// `landing-media` (صور المنتجات) للكتابة والمسح بالمفتاح العام. الحارس بيمنع رجوع النمط ده.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const dir = join(root, "supabase/migrations");
const files = readdirSync(dir).filter((name) => name.endsWith(".sql") && !name.includes("rollback"));

describe("سياسات التخزين", () => {
  it("مفيش سياسة permissive على storage.objects لدور المتصفح", () => {
    const offenders: string[] = [];
    for (const name of files) {
      const sql = readFileSync(join(dir, name), "utf8")
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n");
      // `for all to anon|authenticated` على storage.objects = منح، إلا لو `as restrictive`.
      const policyBlocks = sql.split(/create policy/i).slice(1);
      for (const block of policyBlocks) {
        if (!/on storage\.objects/i.test(block)) continue;
        if (!/for all to (anon|authenticated|public)/i.test(block)) continue;
        if (/as restrictive/i.test(block)) continue;
        offenders.push(`${name}: ${(block.split("\n")[0] ?? "").trim()}`);
      }
    }
    expect(offenders, offenders.join(" · ")).toEqual([]);
  });

  it("والملف اللي شالهم موجود", () => {
    expect(files).toContain("0372_storage_policies_not_permissive.sql");
  });
});
