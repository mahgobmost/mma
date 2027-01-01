// الجلسة بتعيش ١٠ دقايق. أي توكن بيتقرا مرة واحدة ويتخزن (في حالة React، أو في متغير بره الدالة) بيموت
// والمستخدم لسه شغال — والمعاينة في المحرر كانت بتعرض frame فاضي بعد ١٠ دقايق وماتقولش ولا كلمة، لأن
// الـ401 كان بيتحول لـblob ويتعرض كأنه الصفحة. القاعدة: التوكن بيتقرا وقت الاستخدام، ومفيش توكن في حالة.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) {
      if (path === "app/api") continue; // الراوتات بتاخد التوكن من الهيدر، مش من جلسة المتصفح.
      sources(path, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(tsx?)$/.test(name)) out.push(path);
  }
  return out;
}

const screens = [...sources("app"), ...sources("components")];

describe("التوكن بيتقرا وقت الاستخدام", () => {
  it("مفيش شاشة بتحتفظ بتوكن الجلسة في حالة", () => {
    const offenders: string[] = [];
    for (const file of screens) {
      const text = readFileSync(join(root, file), "utf8");
      for (const hit of text.matchAll(/const \[(\w*[Tt]oken\w*), set\w+\] = useState/g)) offenders.push(`${file}: ${hit[1]}`);
    }
    expect(offenders).toEqual([]);
  });

  it("مفيش توكن جلسة بيتكتب في تخزين المتصفح", () => {
    const offenders: string[] = [];
    for (const file of screens) {
      const text = readFileSync(join(root, file), "utf8");
      for (const line of text.split("\n")) {
        if (!/access_token|getSession/.test(line)) continue;
        if (/(localStorage|sessionStorage)\s*\.\s*setItem/.test(line)) offenders.push(`${file}: ${line.trim()}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("كل شاشة بتبعت `Bearer` بتجيب التوكن وقت الاستخدام", () => {
    const offenders: string[] = [];
    for (const file of screens) {
      const text = readFileSync(join(root, file), "utf8");
      if (!/Bearer \$\{/.test(text)) continue;
      // إما بتقرا الجلسة بنفسها، أو بتاخد دالة بترجّع توكن طازة من الأب (`getToken`, `token`).
      const fresh = /getSession\(\)/.test(text) || /getToken\s*\(/.test(text) || /await token\(\)/.test(text);
      if (!fresh) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it("معاينة المحرر: الجلسة وقت الطلب، والرد اللي مش 200 مابيتعرضش كأنه صفحة", () => {
    const editor = readFileSync(join(root, "app/pages/edit/page.tsx"), "utf8");
    expect(editor).not.toContain("previewToken");
    const start = editor.indexOf("const [previewNote");
    expect(start).toBeGreaterThan(-1);
    const chunk = editor.slice(start, start + 2600);
    expect(chunk).toContain("getSession()");
    // الفحص بيسبق الـblob: مفيش `createObjectURL` قبل ما نتأكد إن الرد 200.
    expect(chunk.indexOf("if (!res.ok)")).toBeLessThan(chunk.indexOf("createObjectURL"));
    // والجلسة المنتهية بتتقال بالاسم، والشبكة اللي قطعت ليها جملة تانية.
    expect(chunk).toContain("الجلسة انتهت");
    expect(chunk).toContain("الشبكة قطعت");
  });
});
