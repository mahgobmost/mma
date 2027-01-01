// «التحقق موجود» مش نفس «التحقق مستخدم». الفحص لقى التحقق من السالب في `/org` بس، و`/orders/[id]/edit`
// قبل `-1` وحفظها. الحارس هنا بيعمل جرد: أي `<input type="number">` في التطبيق من غير `min` و`max` = فشل.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RULES, checkNumber, maxOf, minOf } from "./range";

const root = process.cwd();

function tsxFiles(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) tsxFiles(path, found);
    else if (name.endsWith(".tsx") && !name.includes(".test.")) found.push(path);
  }
  return found;
}

describe("كل حقل رقمي له مدى", () => {
  it("مفيش input type=number من غير min وmax", () => {
    const naked: string[] = [];
    for (const file of [...tsxFiles(join(root, "app")), ...tsxFiles(join(root, "components"))]) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (!line.includes('type="number"')) return;
        const block = lines.slice(Math.max(0, index - 6), index + 8).join("\n");
        if (!block.includes("min=") || !block.includes("max=")) {
          naked.push(`${file.slice(root.length + 1)}:${index + 1}`);
        }
      });
    }
    expect(naked).toEqual([]);
  });

  it("والسالب بيترفض في كل مدى", () => {
    for (const rule of Object.values(RULES)) {
      expect(checkNumber(rule, -1).ok).toBe(false);
    }
  });

  it("والسعر صفر مش سعر، والكمية صفر مش كمية", () => {
    expect(checkNumber("order.quantity", "0").ok).toBe(false);
    expect(checkNumber("order.quantity", "2").ok).toBe(true);
    // السطر ده كان `true` — والحارس حفظ الغلط بدل ما يمسكه: الراوت كان بيرفض الصفر بنفسه بسطر تاني
    // (`value <= 0`)، فالقاعدتين اتفقوا في اليوم اللي اتكتبوا فيه وافترقوا بعدها. السعر صفر مش سعر،
    // والتعريف الواحد بقى بيقوله.
    expect(checkNumber("order.unit_price", "0").ok).toBe(false);
    expect(checkNumber("order.unit_price", "-5").ok).toBe(false);
  });

  it("والعربي والفاصلة بيتقروا", () => {
    expect(checkNumber("order.unit_price", "١٢٥")).toEqual({ ok: true, value: 125 });
    expect(checkNumber("order.unit_price", "1,200")).toEqual({ ok: true, value: 1200 });
  });

  it("والسيرفر بيستخدم نفس الدالة", () => {
    const route = readFileSync(join(root, "app/api/orders/amount/route.ts"), "utf8");
    expect(route).toContain('checkNumber("order.quantity"');
    expect(route).toContain('checkNumber("order.unit_price"');
  });

  it("والشاشة بتحقق قبل ما تبعت", () => {
    const screen = readFileSync(join(root, "app/orders/[id]/edit/page.tsx"), "utf8");
    expect(screen).toContain('checkNumber("order.quantity"');
    expect(screen).toContain('checkNumber("order.unit_price"');
  });

  it("والمدى اللي بيتعرض للشاشة من نفس التعريف", () => {
    expect(minOf("order.quantity")).toBe(1);
    expect(maxOf("order.quantity")).toBe(999);
  });
});
