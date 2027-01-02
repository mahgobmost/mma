// راوتات المصادقة الثانية بتكتب على **صاحب الجلسة** بس — مش على مساحة عمل.
//
// السبب إنها في `write-guard-baseline`: حارس «كل راوت كتابة بيفحص حق التعديل» بيسأل عن مساحة،
// والمصادقة الثانية مالهاش مساحة — الحساب بيسجّل جهازه هو. الحارس ده بيثبت السبب بدل ما يسيبه ملاحظة:
// أي كتابة في الراوتات دي على جدول مساحة (منتجات، أوردرات، إعدادات متجر) = أحمر.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = "app/api/mfa";
const routes = readdirSync(join(process.cwd(), DIR), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `${DIR}/${entry.name}/route.ts`);

/** الجداول اللي بتخص الحساب نفسه — الكتابة عليها هي المصادقة الثانية. */
const OWN_TABLES = ["user_mfa", "mfa_backup_codes", "mfa_sessions"];

describe("كتابة المصادقة الثانية على صاحبها", () => {
  it("فيه راوتات مقروءة، ومفيش كتابة على جدول مساحة", () => {
    expect(routes.length).toBeGreaterThanOrEqual(5);
    const offenders: string[] = [];
    for (const route of routes) {
      const source = readFileSync(join(process.cwd(), route), "utf8");
      const writes = [...source.matchAll(/\.from\(\s*"([a-z_]+)"\s*\)\s*\.(insert|update|upsert|delete)\(/g)].map((m) => m[1] ?? "");
      const foreign = writes.filter((table) => !OWN_TABLES.includes(table));
      if (foreign.length) offenders.push(`${route}: ${foreign.join(", ")}`);
    }
    expect(offenders).toEqual([]);
  });

  it("وكلها بتتحقق من الجلسة قبل ما تكتب", () => {
    const noAuth = routes.filter((route) => !/getUser\(|askerOf\(|requireCaller|requireSession|gateForToken/.test(readFileSync(join(process.cwd(), route), "utf8")));
    expect(noAuth).toEqual([]);
  });
});
