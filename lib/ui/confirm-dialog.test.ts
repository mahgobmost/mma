// تأكيد المسح بمودال التطبيق، مش بنافذة المتصفح.
//
// `window.confirm` بيرسم نافذة مش من شكل الشاشة، ومابيتظبطش، وفي متصفحات موبايل بيتقفل أوتوماتيك — فالضغطة
// مابتعملش حاجة خالص وبتقرا كزرار ميت. وكل شاشة كانت بتكتب تأكيدها بنفسها، فكل واحدة شكلها مختلف.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const files: string[] = [];
function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) files.push(full);
  }
}
walk(join(root, "app"));
walk(join(root, "components"));

const screens = [
  "app/schedules/page.tsx",
  "app/agents/page.tsx",
  "app/purchases/page.tsx",
  "app/products/[id]/page.tsx",
  "app/orders/page.tsx",
  "app/orders/[id]/page.tsx",
  "app/plugins/page.tsx",
];

describe("تأكيد المسح", () => {
  it("مفيش window.confirm في أي شاشة", () => {
    const offenders = files.filter((file) => readFileSync(file, "utf8").includes("window.confirm("));
    expect(offenders).toEqual([]);
  });

  it("كل شاشة فيها مسح بتستعمل المودال بتاع التطبيق", () => {
    for (const screen of screens) {
      const source = readFileSync(join(root, screen), "utf8");
      expect(source, screen).toContain('from "@/components/ui/confirm"');
      expect(source, screen).toContain("<Confirm");
    }
  });

  it("المودال بيقفل بالـEscape وبيرسم جوه Modal التطبيق", () => {
    const confirm = readFileSync(join(root, "components/ui/confirm.tsx"), "utf8");
    expect(confirm).toContain("<Modal");
    expect(confirm).toContain("onCancel");
    // The confirm button shows the work in flight, so a second press is not a second delete.
    expect(confirm).toContain("loading={busy}");
  });
});
