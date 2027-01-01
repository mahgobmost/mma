// تصدير CSV كان بيتم في صمت: الملف بينزل فعلًا (BOM، هيدر عربي، صفوف) ومفيش أي رسالة. المستخدم على
// موبايل مش هيعرف الملف راح فين — وده نفس عيلة «الشاشة بتقول حاجة غير اللي حاصل».
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function screens(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...screens(path));
    else if (name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

describe("أي تنزيل بيقول إنه حصل", () => {
  it("كل شاشة بتنزّل ملف بتقول للمستخدم إن الملف نزل", () => {
    const silent: string[] = [];
    for (const file of screens(join(process.cwd(), "app")).concat(screens(join(process.cwd(), "components")))) {
      const source = readFileSync(file, "utf8");
      let at = source.indexOf("link.click()");
      while (at >= 0) {
        const after = source.slice(at, at + 700);
        const said = /set(Note|SheetNote|Toast|Message|Downloaded)\(/.test(after) || /set(Note|SheetNote|Toast|Message|Downloaded)\(/.test(source.slice(Math.max(0, at - 700), at));
        if (!said) silent.push(file.replace(process.cwd() + "/", ""));
        at = source.indexOf("link.click()", at + 1);
      }
    }
    expect(silent, `تنزيل من غير رسالة:\n${[...new Set(silent)].join("\n")}`).toEqual([]);
  });
});
