import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const file = readFileSync("supabase/migrations/0375_rls_for_all_policies_require_editor.sql", "utf8");
const rollback = readFileSync("supabase/migrations/0375_rls_for_all_policies_require_editor.rollback.sql", "utf8");

// المقيس على الحي (٢ يناير ١٢:٢٣): التسعة جداول × ٤ = **٣٦ سياسة**، وصفر `cmd = 'ALL'`.
// الملف ده بقى مطابق للمقيس: كل جدول ليه read/insert/update/delete، ومفيش `for all` واحدة.
const TABLES: Array<[string, string]> = [
  ["ad", "agent_definitions"],
  ["av", "agent_versions"],
  ["bbc", "brand_brain_conflicts"],
  ["cl", "clients"],
  ["pf", "project_files"],
  ["pr", "projects"],
  ["sov", "stage_output_versions"],
  ["so", "stage_outputs"],
  ["store_domains", "store_domains"],
];

/** الكود بس: التعليقات بتحكي التاريخ ومش سياسات. */
const code = (sql: string) =>
  sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

describe("السياسات المفصولة على التسعة", () => {
  it("٤ سياسات لكل جدول بالاسم الحقيقي", () => {
    const live = code(file);
    for (const [prefix, table] of TABLES) {
      for (const cmd of ["read", "insert", "update", "delete"]) {
        expect(live, `${prefix}_${cmd}`).toContain(`create policy ${prefix}_${cmd} on public.${table}`);
      }
    }
  });
  it("٣٦ سياسة بالظبط، ومفيش for all واحدة في الكود", () => {
    const live = code(file);
    expect((live.match(/create policy /g) ?? []).length).toBe(36);
    expect(live).not.toMatch(/for all/i);
  });
  it("وبيشيل الاسم القديم *_all عشان التركيب من الصفر مايورّثهوش", () => {
    const live = code(file);
    for (const [prefix, table] of TABLES) {
      expect(live, `${prefix}_all`).toContain(`drop policy if exists ${prefix}_all on public.${table}`);
    }
  });
  it("والـrollback بيشيل الـ٣٦ قبل ما يرجّع الشكل القديم (مفيش سيتين ALL)", () => {
    const back = code(rollback);
    for (const [prefix, table] of TABLES) {
      for (const cmd of ["read", "insert", "update", "delete"]) {
        expect(back, `${prefix}_${cmd}`).toContain(`drop policy if exists ${prefix}_${cmd} on public.${table}`);
      }
    }
  });
});
