// قايمة بتفتح فوق الشاشة ومفيش حاجة بتقول إنها فتحت: قارئ الشاشة بيقرا زر مابيتغيرش، والقياس الآلي
// بيشوف زر بلا علاقة. القاعدة: كل زر بيفتح لوحة بيقول إنه بيفتحها (`aria-haspopup`)، وحالتها
// (`aria-expanded`)، وبينها وبين مين (`aria-controls` → `id` موجود في نفس الملف)، واللوحة نفسها ليها
// `role` واسم.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const files = ["app/orders/page.tsx", "app/orders/[id]/page.tsx"];

describe("كل لوحة بتفتح من زر ليها اسم وربط", () => {
  for (const file of files) {
    it(`${file}: كل aria-expanded معاه aria-controls لمعرّف موجود`, () => {
      const text = readFileSync(join(root, file), "utf8");
      const controls = [...text.matchAll(/aria-controls="([^"]+)"/g)].map((hit) => hit[1]!);
      const expanded = [...text.matchAll(/aria-expanded=/g)].length;
      expect(expanded).toBeGreaterThanOrEqual(2);
      expect(controls.length).toBe(expanded);
      for (const id of controls) expect(text).toContain(`id="${id}"`);
    });

    it(`${file}: اللوحات ليها role واسم`, () => {
      const text = readFileSync(join(root, file), "utf8");
      const panels = [...text.matchAll(/<div id="([^"]+)" className="eo-[^"]*(?:pop|pop-wide|pop-status)[^"]*" role="([a-z]+)" aria-label="([^"]+)"/g)];
      expect(panels.length).toBeGreaterThanOrEqual(2);
      for (const [, id, role, label] of panels) {
        expect(id!.length).toBeGreaterThan(3);
        expect(["dialog", "menu"]).toContain(role!);
        expect(label!.length).toBeGreaterThan(2);
      }
    });
  }

  it("قائمة حالة الطلب على شاشة الأوردر بقت dialog مربوطة بالزر", () => {
    const detail = readFileSync(join(root, "app/orders/[id]/page.tsx"), "utf8");
    expect(detail).toContain('aria-controls="order-status-menu"');
    expect(detail).toContain('<div id="order-status-menu" className="eo-d-pop" role="dialog" aria-label="حالة الطلب">');
    // والزرار بيقول حالته، مش سايبها للتخمين.
    const trigger = detail.slice(detail.indexOf('aria-controls="order-status-menu"') - 400, detail.indexOf('aria-controls="order-status-menu"'));
    expect(trigger).toContain('aria-haspopup="dialog"');
    expect(trigger).toContain("aria-expanded={menu === \"status\"}");
  });
});
