// «مش ينفع تنزّل آخر مالك» stayed after the owner was made an admin, and «الباسورد الحالي غلط» stayed after
// the right one was typed. A banner with no end is a banner the next message hides behind.
//
// The fix is one rule in the kit, not a timer on forty screens: every banner closes itself, and the close
// button is always there.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const kit = readFileSync(join(process.cwd(), "components/ui/kit.tsx"), "utf8");
const banner = kit.slice(kit.indexOf("export function Banner("), kit.indexOf("export function Tabs("));

describe("الرسالة ليها عمر", () => {
  it("بتقفل لوحدها، والخطأ بيقعد أطول من الملاحظة", () => {
    expect(banner).toContain("const ttl = seconds ?? (tone === \"error\" ? 20 : 9);");
    expect(banner).toContain("setTimeout(");
    expect(banner).toContain("setGone(true)");
  });

  it("وزرار الإغلاق موجود دايمًا، مش بس لما الشاشة تبعت onClose", () => {
    expect(banner).not.toContain("{onClose ? (");
    expect(banner).toContain('aria-label="إغلاق"');
  });

  it("رسالة جديدة بتبدأ العد من أول، وإعادة الرسم مابتعيدهاش", () => {
    // التوقيت متعلق بالنص مش بالدالة: كل شاشة بتبعت arrow جديد كل رسم.
    expect(banner).toContain("[ttl, title, said, sticky]");
  });
});
