// تصدير CSV لمستخدمين عرب بيفتحوه في Excel. من غير BOM (`\uFEFF`) في أول الملف، العربي بيتحوّل
// لرموز مش مقروءة — الملف سليم في Sheets وبايب في Excel، وده أسوأ نوع من العيوب: بيبان شغال.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

describe("CSV وExcel", () => {
  it("كل ملف CSV بيبدأ بـBOM", () => {
    const offenders: string[] = [];
    for (const file of [...files(join(root, "app")), ...files(join(root, "lib"))]) {
      if (file.includes(".test.")) continue;
      const text = readFileSync(file, "utf8");
      if (!/text\/csv/.test(text)) continue;
      // كل بناء جسم CSV لازم يكون فيه `\uFEFF` قبل المحتوى.
      const bodies = text.match(/new Blob\(\[|new NextResponse\(`/g) ?? [];
      const bom = (text.match(/\\uFEFF/g) ?? []).length;
      if (bodies.length > bom) offenders.push(`${file.slice(root.length + 1)} (bodies ${bodies.length} · bom ${bom})`);
    }
    expect(offenders).toEqual([]);
  });
});
