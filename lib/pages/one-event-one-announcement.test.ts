// «رجعت لنسخة ٠٥:٤٣» اتعلنت مرتين: `role=status` اتنين في الـDOM بنفس الجملة، وقارئ الشاشة بيسمع
// الرجوع مرتين. `aria-hidden` على النص جوه المنطقة مابيمنعش الإعلان في كل القارئات — الحل إن الجملة
// تبقى في منطقة إعلان واحدة، والسطر التاني يقول حالته هو.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/pages/edit/page.tsx"), "utf8");

describe("حدث واحد = إعلان واحد", () => {
  it("جملة الرجوع مش موجودة في سطر الحفظ", () => {
    const saveLine = page.slice(page.indexOf("The save line: dirty"), page.indexOf("signedIn === false"));
    expect(saveLine).not.toContain("versionNote");
  });

  it("وهي معلنة من البانر العائم لوحده", () => {
    const banner = page.slice(page.indexOf("{versionNote ? ("));
    expect(banner.slice(0, 200)).toContain('role="status"');
    expect(banner.slice(0, 1600)).toContain("{versionNote}");
  });

  it("والسطر بيقول حالته: تعديلات مش محفوظة أو اتحفظ", () => {
    expect(page).toContain('dirty ? "فيه تعديلات مش محفوظة — اضغطي «حفظ»" : saveNote');
  });
});
