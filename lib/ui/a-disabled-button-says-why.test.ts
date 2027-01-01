// زر مقفول من غير سبب ظاهر = المستخدم بيدوس ومفيش حاجة بتحصل. `title` لوحده مايتحسبش: على الموبايل
// مفيش hover، وقارئ الشاشة مش بيقراه كسبب.
//
// الريبو فيه مواضع قديمة كتير (١٣٨ في الأساس)، فالقاعدة بتتنفّذ كـ**سقّاطة**: العدد المسموح لكل ملف
// متسجل في `disabled-baseline.json`، وأي زيادة بتفشل. الرقم بينزل ومش بيطلع — أي زر جديد لازم سبب ظاهر
// (`data-why` أو `role="alert"`/`ErrorLine` جنبه، أو `aria-describedby` بيشاور على نص ظاهر).
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const baseline = JSON.parse(readFileSync(join(root, "lib/ui/disabled-baseline.json"), "utf8")) as Record<string, number>;

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".tsx") && !name.includes(".test.")) out.push(path);
  }
  return out;
}

function unexplained(file: string): number {
  const lines = readFileSync(file, "utf8").split("\n");
  let count = 0;
  lines.forEach((line, index) => {
    if (!line.includes("disabled=")) return;
    const block = lines.slice(index, index + 6).join("\n");
    const window = lines.slice(Math.max(0, index - 10), index + 16).join("\n");
    // `why=` هو نفس السبب لما الزرار يكون `<Button>` من الكِت: الكومبوننت بيحوّله لـ`data-why` و`title`
    // على العنصر اللي بيترسم، فالسبب بيوصل للـDOM فعلًا مش بيفضل في الـsource.
    const explained = block.includes("aria-describedby") || window.includes('role="alert"') || window.includes("ErrorLine") || window.includes("data-why") || /why=\{/.test(block);
    if (!explained) count += 1;
  });
  return count;
}

describe("الزر المقفول بيقول ليه", () => {
  it("مفيش ملف زاد عدد أزراره المقفولة من غير سبب", () => {
    const grown: string[] = [];
    for (const file of [...files(join(root, "app")), ...files(join(root, "components"))]) {
      const key = file.slice(root.length + 1);
      const now = unexplained(file);
      const allowed = baseline[key] ?? 0;
      if (now > allowed) grown.push(`${key}: ${allowed} → ${now}`);
    }
    expect(grown).toEqual([]);
  });
});
