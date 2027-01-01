// «مقدرناش ننشئ الحساب: » — نقطتين وفاضل. الرسالة جاية من `error.message` اللي بيكون فاضي لما الشبكة
// تقطع، والـfallback كان هو كمان بينتهي بنقطتين. النص اللي بيوصل الشاشة لازم يكون جملة: ١٥ حرف على الأقل
// وبينتهي بحرف أو علامة وقف، مش بنقطتين ولا بشرطة.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const CALLS = /\b(setError|setNote|setMsg|setMessage|setVersionNote|setCostError|humanError|humanWriteError)\(/;

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".tsx") || name.endsWith(".ts")) out.push(path);
  }
  return out;
}

// نص حرفي جوّه نداء رسالة — العربي بس، عشان ما نمسكش رسائل تقنية.
const LITERAL = /"([^"\\]*[\u0600-\u06FF][^"\\]*)"/g;

describe("الرسالة جملة", () => {
  it("مفيش نص معروض بينتهي بنقطتين أو بشرطة", () => {
    const offenders: string[] = [];
    for (const file of [...files(join(root, "app")), ...files(join(root, "lib"))]) {
      if (file.includes(".test.")) continue;
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, index) => {
          if (!CALLS.test(line)) return;
          for (const match of line.matchAll(LITERAL)) {
            const literal = match[1] ?? "";
            // الـtemplate اللي فيه `${}` بيتجمّع وقت التشغيل، فمش بنحكم على جزء منه.
            if (literal.includes("${") || match[0].includes("`")) continue;
            const text = literal.trim();
            if (text.length < 15) continue;
            if (/[:：—–-]$/.test(text)) offenders.push(`${file.slice(root.length + 1)}:${index + 1} «${text.slice(-24)}»`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });
});
