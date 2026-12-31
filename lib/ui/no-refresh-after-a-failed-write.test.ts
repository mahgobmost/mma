// «حدّث الصفحة» بعد فشل حفظ بيمسح اللي المستخدم كتبه — أسوأ من الرسالة الغلط. القاعدة: رسالة الفشل
// تقول (١) إيه اللي فشل (٢) إيه اللي يعمله، والتحديث مش جواب لحفظ مامشيش. التحديث مسموح في فشل **قراية**
// بس، لأن مفيش حاجة مكتوبة بتضيع.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(tsx?)$/.test(name)) out.push(path);
  }
  return out;
}

/** كلام الفشل في الكتابة، وبعده طلب تحديث الصفحة في نفس الجملة. */
const FAILED_WRITE = /(متمسحش|ماتمسحش|ماتغيرش|مااتغيرش|ماتحفظش|مااتحفظتش|ماتحفظتش|ماحصلش حفظ|مامشيش|مامشى|فشل)/;
const ASKS_REFRESH = /(حدّث|حدث|تحدّث|تحديث)[^\n"'`]{0,12}الصفحة/;

describe("مفيش «حدّث الصفحة» بعد فشل حفظ", () => {
  it("مفيش جملة تجمع فشل كتابة مع طلب تحديث الصفحة", () => {
    const files = [...sources("app"), ...sources("lib"), ...sources("components")];
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(join(root, file), "utf8");
      // كل نص بين علامتي اقتباس أو بين قوسين مائل، واحد واحد.
      for (const match of text.matchAll(/"([^"\n]{8,240})"|`([^`\n]{8,240})`/g)) {
        const sentence = match[1] ?? match[2] ?? "";
        if (FAILED_WRITE.test(sentence) && ASKS_REFRESH.test(sentence)) offenders.push(`${file}: ${sentence}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("رسالة فشل الحفظ بتقول الفعل اللي فشل", () => {
    const themes = readFileSync(join(root, "app/themes/page.tsx"), "utf8");
    // مسارات الحفظ في الشاشة دي كلها بتقول «مامشيش» — مفيش واحد فيهم بيلوم قراية المستخدم ماطلبها.
    const saveFailures = [...themes.matchAll(/setNote\(`([^`]*(?:مامشيش|مامشى)[^`]*)`\)/g)].map((hit) => hit[1]);
    expect(saveFailures.length).toBeGreaterThanOrEqual(4);
    for (const sentence of saveFailures) expect(sentence).not.toContain("قراية الصفحة فشلت");
  });
});
