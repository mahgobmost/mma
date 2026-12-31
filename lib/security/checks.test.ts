// Two controls that are proven here instead of promised in a document: every table is closed by RLS,
// and no source file carries a secret.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS = "supabase/migrations";

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => join(MIGRATIONS, name));
}

function tablesIn(file: string): string[] {
  const sql = readFileSync(file, "utf8");
  // A table can be created schema-qualified (`create table public.x`), and 0130 creates one inside
  // an `execute '…'` — the text is still in the file, so the name is still readable here.
  return [...sql.matchAll(/create table (?:if not exists )?(?:public\.)?([a-z_]+)/gi)].map((match) => String(match[1]).toLowerCase());
}

function hasRls(file: string, table: string): boolean {
  const sql = readFileSync(file, "utf8");
  // `alter table if exists public.x enable row level security` is the same statement as
  // `alter table x enable row level security`. The check used to demand the bare form, so 0130 — where
  // the table is created inside dynamic SQL and closed right after — was reported as an open table
  // when it is closed. The rule is "the file closes it", not "it closes it in one spelling".
  return new RegExp(`alter table (?:if exists )?(?:public\\.)?${table}\\s+enable row level security`, "i").test(sql);
}

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "coverage", "dist", "build"]);
const SCAN_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".sql"]);

function sourceFiles(dir = ".", found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(dir, entry);
    const stats = statSync(path);
    if (stats.isDirectory()) {
      sourceFiles(path, found);
      continue;
    }
    if (SCAN_EXTENSIONS.has(extname(entry))) found.push(path);
  }
  return found;
}

/** The shapes a real credential takes. A placeholder or a variable name never matches these. */
const SECRET_SHAPES: Array<{ name: string; pattern: RegExp }> = [
  { name: "مفتاح خاص", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]{40,}?-----END [A-Z ]*PRIVATE KEY-----/ },
  { name: "JWT", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { name: "مفتاح مزوّد", pattern: /\bsk-[A-Za-z0-9]{24,}\b/ },
  { name: "مفتاح Supabase", pattern: /\bsb_secret_[A-Za-z0-9]{10,}\b/ },
  { name: "مفتاح AWS", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "سر مكتوب في كود", pattern: /\b(?:api[_-]?key|secret|password|token)\s*[:=]\s*["'][A-Za-z0-9_\-]{28,}["']/i },
];

describe("every table is closed by default", () => {
  it("enables row level security in the migration that creates each table", () => {
    const open: string[] = [];
    let total = 0;
    for (const file of migrationFiles()) {
      for (const table of tablesIn(file)) {
        total += 1;
        if (!hasRls(file, table)) open.push(`${table} (${file})`);
      }
    }
    expect(total).toBeGreaterThan(50);
    expect(open).toEqual([]);
  });

  it("finds the tables it is supposed to be checking", () => {
    const all = migrationFiles().flatMap(tablesIn);
    expect(all).toContain("landing_orders");
    expect(all).toContain("organization_settings");
    expect(all).toContain("brand_brain_fields");
  });
});

describe("no secret lives in the repository", () => {
  it("scans every source file and finds none", () => {
    const files = sourceFiles(".");
    expect(files.length).toBeGreaterThan(200);
    const found: string[] = [];
    for (const file of files) {
      let content: string;
      try {
        content = readFileSync(file, "utf8");
      } catch {
        continue;
      }
      for (const shape of SECRET_SHAPES) {
        if (shape.pattern.test(content)) found.push(`${shape.name} في ${file}`);
      }
    }
    expect(found).toEqual([]);
  });

  it("would catch a key if one were written, so the scan is not decorative", () => {
    const planted = 'const key = "sk-' + "a".repeat(32) + '";';
    expect(SECRET_SHAPES.some((shape) => shape.pattern.test(planted))).toBe(true);
  });
});
