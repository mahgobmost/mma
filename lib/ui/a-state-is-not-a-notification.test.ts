// «مفيش متجر منشور لسه» is why the shipping screen has no boxes.
//
// Making every banner close itself was right for a saved-or-failed sentence and wrong for a condition that
// stops the screen: after nine seconds the new merchant sat in front of a blank page and a button that
// answered nothing. A state stays; a notification goes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const kit = read("components/ui/kit.tsx");

describe("الحالة تفضل، والإشعار يمشي", () => {
  it("البانر ليه وضع ثابت", () => {
    expect(kit).toContain("sticky = false");
    expect(kit).toContain("if (sticky) return;");
  });

  it("كل شرط بيمنع شاشة من الشغل ثابت", () => {
    const blocking: Array<[string, string]> = [
      // العنوان هنا تعبير شرطي، فالنص بيدور في الملف مش في `title="…"`.
      ["app/shipping/page.tsx", "مفيش متجر منشور لسه"],
      ["app/shipping/page.tsx", "مفيش محافظة بسعر شحن"],
      ["app/store-pages/page.tsx", "مفيش صفحة متجر منشورة بعد"],
      ["app/themes/page.tsx", "المتجر مش منشور على لينك لسه"],
      ["app/plugins/page.tsx", "الإرسال مش مفعّل على السيرفر"],
      ["app/kpi/page.tsx", "لسه مفيش تشغيل"],
      ["app/orders/new/page.tsx", "أسعار الشحن مش مقروءة دلوقتي"],
    ];
    for (const [path, title] of blocking) {
      const source = read(path);
      expect(source).toContain("<Banner sticky");
      expect(source).toContain(title);
    }
  });

  it("رقم مش كامل مش إشعار: الكارت اللي فوقه بيفضل محتاج الشرح", () => {
    for (const path of ["app/reports/sales/page.tsx", "app/reports/inventory/page.tsx", "app/kpi/page.tsx"]) {
      expect(read(path)).toContain("<Banner sticky");
    }
  });
});
