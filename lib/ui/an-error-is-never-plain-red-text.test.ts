// رسالة خطأ مكتوبة بنص أحمر عادي مش بتتقري كخطأ: مفيش خانة، مفيش `role="alert"`، وقارئ الشاشة بيعديها.
// والقاعدة اللي الشاشات كلها بتمشي عليها: أي رسالة خطأ = `Banner` أو `ErrorLine` (الاتنين `role="alert"`).
//
// الجارد بيدوّر على النمط اللي كان بيتكرر: لون أحمر + متغيّر خطأ (`error` / `failed` / `problems` …) على
// عنصر من غير `role="alert"` ومن غير خانة (`border`/`background`). العنصر اللي فيه خانة أصلاً هو بانر
// مصغّر، فمش محتاج يتغيّر.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const RED = /#a11\b|#b42318|#B42318|#BD1F13|var\(--danger/i;
const ERRORISH = /\{(error|failed|refusal|problems?|warn\w*|message|costError)\b/;
const ALREADY_A_BOX = /role="alert"|Banner|ErrorLine|border|background/;

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".tsx") || name.endsWith(".ts")) out.push(path);
  }
  return out;
}

describe("الخطأ مش نص أحمر عادي", () => {
  it("مفيش رسالة خطأ بنص أحمر من غير `role=alert` أو خانة", () => {
    const offenders: string[] = [];
    for (const file of [...files(join(root, "app")), ...files(join(root, "components"))]) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (!RED.test(line) || !ERRORISH.test(line) || ALREADY_A_BOX.test(line)) return;
        offenders.push(`${file.slice(root.length + 1)}:${index + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it("و`ErrorLine` نفسها `role=alert` وثابتة (مش بتختفي زي البانر)", () => {
    const kit = readFileSync(join(root, "components/ui/kit.tsx"), "utf8");
    const start = kit.indexOf("export function ErrorLine");
    expect(start).toBeGreaterThan(-1);
    const body = kit.slice(start, start + 620);
    expect(body).toContain('role="alert"');
    expect(body).not.toContain("setTimeout");
    expect(body).not.toContain("useState");
  });
});

// نص القاعدة الإنجليزي (`column store_products.cost does not exist`) وصل بانر على شاشة تاجر. الردود بقت
// بتعدّي على `humanError` اللي بيسجّل النص الخام ويرجّع جملة عربية.
describe("ردود الـAPI", () => {
  it("مفيش رسالة رد بتحمل نص خطأ القاعدة زي ما هو", () => {
    const offenders: string[] = [];
    for (const file of files(join(root, "app/api")).filter((path) => path.endsWith(".ts"))) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, index) => {
          if (!/(fail|refuse|NextResponse\.json)\(/.test(line)) return;
          if (!/\.error\.message/.test(line)) return;
          // سطر بيستخدم النص الخام للاختبار (`/duplicate key/.test(...)`) مش بيرجّعه للمستخدم.
          if (/\.test\(/.test(line)) return;
          offenders.push(`${file.slice(root.length + 1)}:${index + 1}`);
        });
    }
    expect(offenders).toEqual([]);
  });
});

// فشل قراية الأوردرات كان بيطلع جملة حمرا فوق جدول فاضي، والجدول يقول «مفيش طلبات في «الكل»» — قراءة
// مرفوضة بتتقري كقايمة فاضية. القايمة الفاضية بقت بتتقال بس لما مفيش خطأ.
describe("فشل القراية مش قايمة فاضية", () => {
  it("الحالة الفاضية مربوطة بغياب الخطأ", () => {
    const page = readFileSync(join(root, "app/orders/page.tsx"), "utf8");
    expect(page).toContain("rows.length === 0 && !error");
    expect(page).toContain('role="alert"');
  });
});
