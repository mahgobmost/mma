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
    // `help=` على `Input` بيتحوّل لـ`aria-describedby` على العنصر المقفول — السبب بيوصل للـDOM.
    const explained = block.includes("aria-describedby") || block.includes("help={") || window.includes('role="alert"') || window.includes("ErrorLine") || window.includes("data-why") || /why=\{/.test(block);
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

// سبب الزرار المقفول مايكونش `null` وهو المفروض سبب.
//
// العطل المقيس: زرار في `/products` مقفول للمشاهد و`why={roleLoading || !canManage ? roleMessage ?? undefined : undefined}`
// — والرسالة بتبقى `null` لما الدور يبقى جاهز ومشاهد، فالزرار بيتقفل ومابيقولش ليه. السبب لازم يكون
// له سقوط مكتوب (`roleWhy`)، مش رسالة ممكن تيجي فاضية.
describe("السبب مش رسالة ممكن تكون فاضية", () => {
  it("مفيش why/data-why مبني على roleMessage ?? undefined", () => {
    const offenders: string[] = [];
    for (const file of [...files(join(root, "app")), ...files(join(root, "components"))]) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, at) => {
        if (!/why=\{/.test(line)) return;
        if (/roleMessage\s*\?\?\s*undefined/.test(line)) offenders.push(`${file.slice(root.length + 1)}:${at + 1}`);
      });
    }
    expect(offenders, offenders.join(" · ")).toEqual([]);
  });

  it("وكل شاشة فيها دور بتعرّف سبب بسقوط، والزرار المقفول بيقراه", () => {
    for (const path of ["app/products/page.tsx", "app/themes/page.tsx"]) {
      const source = readFileSync(join(root, path), "utf8");
      expect(source, `${path}: مفيش roleWhy بسقوط`).toMatch(/const roleWhy = roleMessage \?\? "/);
      expect(source, `${path}: مفيش writeWhy`).toMatch(/const writeWhy = roleLoading \|\| !canManage \? roleWhy : undefined;/);
      // الزرار المقفول بياخد السبب من writeWhy، مش من رسالة الدور على طول.
      expect(source, `${path}: زرار مقفول بيقرا الرسالة على طول`).not.toMatch(/why=\{[^}]*roleMessage/);
    }
  });
});

// `<Button data-why={…}>` بيتشال في الكِت.
//
// العطل المقيس: ٧ أزرار «أرشفة» في `/products` كانوا مقفولين وسببهم مكتوب في `data-why` — و`Button`
// مابيمرّرش الأتريبيوتس اللي مابيعرفهاش، فالاتنين (title وdata-why) مكانوش بيوصلوا للـDOM خالص.
// السبب على `Button` اسمه `why`، وهو اللي بيتحوّل لـ`title` و`data-why` على العنصر.
describe("سبب زرار الكِت اسمه why", () => {
  it("مفيش <Button data-why>", () => {
    const offenders: string[] = [];
    for (const file of [...files(join(root, "app")), ...files(join(root, "components"))]) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, at) => {
        if (!/<Button\b/.test(line)) return;
        // نص فتح الزرار كامل: من `<Button` لحد `>` اللي بيقفله.
        const tag: string[] = [];
        for (let end = at; end < Math.min(lines.length, at + 16); end++) {
          const row = lines[end] ?? "";
          tag.push(row);
          const trimmed = row.trimEnd();
          if (trimmed.endsWith(">") && !trimmed.endsWith("=>")) break;
        }
        if (tag.join("\n").includes("data-why=")) offenders.push(`${file.slice(root.length + 1)}:${at + 1}`);
      });
    }
    expect(offenders, offenders.join(" · ")).toEqual([]);
  });
});
