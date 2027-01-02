// رفض الكتابة بيقول الكتابة، ورفض القراية بيقول القراية.
//
// العطل المقيس (لفة التجارب): المشاهد جرّب يضيف كوبون فقرا «مش من حقك تشوف البيانات دي» — الحجب صح
// (صفر صف اتكتب) والنص غلط: بيقول «تشوف» لعملية كتابة. اللي اترفض إنه **يعدّل**.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { humanWriteError } from "./error-text";

const root = process.cwd();

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (/\.(ts|tsx)$/.test(name) && !name.includes(".test.")) out.push(path);
  }
  return out;
}

describe("رفض الكتابة", () => {
  it("بيقول «تعدّل» و«قراءة بس»، مش «تشوف البيانات»", () => {
    const sentence = humanWriteError({ code: "42501", message: "new row violates row-level security policy" });
    expect(sentence).toContain("تعدّل");
    expect(sentence).toContain("قراءة بس");
    expect(sentence).not.toContain("تشوف البيانات");
  });

  it("ومفيش شاشة بتمرّر خطأ كتابة على نص القراية", () => {
    const offenders: string[] = [];
    for (const file of files(join(root, "app"))) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, index) => {
          if (!/\bhumanError\(/.test(line)) return;
          // خطأ كتابة: نتيجة `insert/update/delete` — اسمه في الكود `write`/`del`/`ins`/`upd`/`save`.
          if (/\b(write|del|ins|upd|save|inserted|updated|deleted)\.error\b/.test(line)) {
            offenders.push(`${file.slice(root.length + 1)}:${index + 1}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });
});
